import type {
  ClassifyRequestMessage,
  ClassifyResponseMessage,
  CommentPayload,
  ExtensionMessage,
  StatsUpdateMessage,
  Verdict,
} from '../shared/types';
import { readSettings } from '../shared/settings';
import { incrementStats } from '../shared/stats';
import { commentKey } from '../content/shared/verdict-cache';

/**
 * Background role:
 *  1. Receive classify requests from content scripts, call the backend,
 *     return verdicts.
 *  2. Hold a cross-tab LRU so if the same comment text shows up on another
 *     tab/post, we skip the network call.
 *  3. Accumulate stats for the popup.
 *
 * Deliberately narrow surface — the heavy lifting is on the server.
 */

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_CACHE = 5_000;
const sharedCache = new Map<string, Verdict>();

function cacheGet(key: string): Verdict | undefined {
  const v = sharedCache.get(key);
  if (!v) return undefined;
  sharedCache.delete(key);
  sharedCache.set(key, v);
  return v;
}

function cacheSet(key: string, verdict: Verdict): void {
  if (sharedCache.has(key)) sharedCache.delete(key);
  sharedCache.set(key, verdict);
  if (sharedCache.size > MAX_CACHE) {
    const oldest = sharedCache.keys().next().value;
    if (oldest !== undefined) sharedCache.delete(oldest);
  }
}

async function callBackend(
  backendUrl: string,
  comments: CommentPayload[],
): Promise<Verdict[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const resp = await fetch(`${backendUrl.replace(/\/$/, '')}/api/extension/classify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comments }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      throw new Error(`Backend ${resp.status}: ${body.slice(0, 200)}`);
    }
    const json = (await resp.json()) as { results?: Verdict[] };
    if (!Array.isArray(json.results)) throw new Error('Malformed response');
    return json.results;
  } finally {
    clearTimeout(timer);
  }
}

async function handleClassify(
  req: ClassifyRequestMessage,
): Promise<ClassifyResponseMessage> {
  const settings = await readSettings();
  if (!settings.enabled) {
    return {
      type: 'classify:response',
      results: req.comments.map<Verdict>((c) => ({
        id: c.id,
        label: 'clean',
        confidence: 0,
        reason: '',
      })),
    };
  }

  // Split into cached and uncached.
  const verdicts: Verdict[] = [];
  const toFetch: CommentPayload[] = [];
  const keyById = new Map<string, string>();

  for (const c of req.comments) {
    const key = commentKey(c.text);
    keyById.set(c.id, key);
    const hit = cacheGet(key);
    if (hit) {
      verdicts.push({ ...hit, id: c.id });
    } else {
      toFetch.push(c);
    }
  }

  if (toFetch.length === 0) {
    return { type: 'classify:response', results: verdicts };
  }

  try {
    const fetched = await callBackend(settings.backendUrl, toFetch);
    for (const v of fetched) {
      const src = toFetch.find((c) => c.id === v.id);
      if (!src) continue;
      cacheSet(commentKey(src.text), v);
      verdicts.push(v);
    }
    return { type: 'classify:response', results: verdicts };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[SpamScope] backend classify failed:', message);
    // Treat any uncached comment as clean so we degrade gracefully instead of blocking the UI.
    for (const c of toFetch) {
      verdicts.push({ id: c.id, label: 'clean', confidence: 0, reason: '' });
    }
    return { type: 'classify:response', results: verdicts, error: message };
  }
}

function isClassifyMessage(msg: unknown): msg is ClassifyRequestMessage {
  return !!msg && typeof msg === 'object' && (msg as { type?: unknown }).type === 'classify';
}

function isStatsMessage(msg: unknown): msg is StatsUpdateMessage {
  return !!msg && typeof msg === 'object' && (msg as { type?: unknown }).type === 'stats:update';
}

chrome.runtime.onMessage.addListener((msg: ExtensionMessage, _sender, sendResponse) => {
  if (isClassifyMessage(msg)) {
    handleClassify(msg).then(sendResponse);
    return true; // keep the channel open for async response
  }
  if (isStatsMessage(msg)) {
    void incrementStats(msg.platform, {
      hidden: msg.hidden,
      warned: msg.warned,
      scanned: msg.scanned,
    });
    return false;
  }
  return false;
});

chrome.runtime.onInstalled.addListener(() => {
  console.log('[SpamScope] installed/updated');
});
