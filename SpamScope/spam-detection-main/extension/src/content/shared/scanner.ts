import type { CommentPayload, Platform, StatsUpdateMessage } from '../../shared/types';
import { ClassifierQueue } from './classifier-queue';
import { commentKey, VerdictCache } from './verdict-cache';
import { applyVerdict, isProcessed } from './ui';

/**
 * Platform-specific DOM adapter. Each content script implements this once.
 *
 * `rootSelectors` - candidate containers to observe for mutations. The scanner
 * will watch the first one that appears (YouTube loads comments lazily; Instagram
 * swaps the comment container whenever the post modal changes).
 *
 * `extract` - turns a DOM node into a stable payload, or returns null if the
 * node isn't actually a comment we should classify.
 */
export interface PlatformAdapter {
  readonly platform: Platform;
  readonly rootSelectors: string[];
  readonly commentSelector: string;
  extract(el: HTMLElement): CommentPayload | null;
}

export interface ScannerOptions {
  isEnabled: () => boolean;
}

export function startScanner(adapter: PlatformAdapter, options: ScannerOptions): () => void {
  const cache = new VerdictCache();
  const queue = new ClassifierQueue(adapter.platform);
  let hidden = 0;
  let warned = 0;
  let scanned = 0;
  let pushTimer: ReturnType<typeof setTimeout> | null = null;

  const pushStats = (): void => {
    if (pushTimer !== null) return;
    pushTimer = setTimeout(() => {
      pushTimer = null;
      const msg: StatsUpdateMessage = {
        type: 'stats:update',
        platform: adapter.platform,
        hidden,
        warned,
        scanned,
      };
      hidden = 0;
      warned = 0;
      scanned = 0;
      chrome.runtime.sendMessage(msg).catch(() => {
        /* background may not be alive during shutdown */
      });
    }, 1000);
  };

  const processNode = async (el: HTMLElement): Promise<void> => {
    if (!options.isEnabled()) return;
    if (isProcessed(el)) return;
    const payload = adapter.extract(el);
    if (!payload || !payload.text.trim()) return;

    scanned += 1;

    const cacheKey = commentKey(payload.text);
    const cached = cache.get(cacheKey);
    if (cached) {
      const state = applyVerdict(el, { ...cached, id: payload.id });
      if (state === 'hidden') hidden += 1;
      else if (state === 'warned') warned += 1;
      pushStats();
      return;
    }

    try {
      const verdict = await queue.classify(payload);
      cache.set(cacheKey, verdict);
      // Element may have been removed by the platform during the round-trip.
      if (!el.isConnected) return;
      const state = applyVerdict(el, verdict);
      if (state === 'hidden') hidden += 1;
      else if (state === 'warned') warned += 1;
      pushStats();
    } catch (err) {
      console.debug('[SpamScope] classify failed for node', err);
    }
  };

  const scanWithin = (root: ParentNode): void => {
    const nodes = root.querySelectorAll<HTMLElement>(adapter.commentSelector);
    nodes.forEach((n) => void processNode(n));
  };

  const observe = (root: HTMLElement): MutationObserver => {
    scanWithin(root);
    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((n) => {
          if (!(n instanceof HTMLElement)) return;
          if (n.matches?.(adapter.commentSelector)) void processNode(n);
          scanWithin(n);
        });
      }
    });
    obs.observe(root, { childList: true, subtree: true });
    return obs;
  };

  /**
   * Root containers can unmount (Instagram post modal close) or mount late
   * (YouTube's #comments arrives long after page load). Re-hunt on a low-freq
   * timer and also watch `document.body` so we notice SPA navigations.
   */
  let rootObserver: MutationObserver | null = null;
  let rootEl: HTMLElement | null = null;

  const attachRoot = (): void => {
    for (const selector of adapter.rootSelectors) {
      const el = document.querySelector<HTMLElement>(selector);
      if (el && el !== rootEl) {
        rootObserver?.disconnect();
        rootEl = el;
        rootObserver = observe(el);
        return;
      }
    }
  };

  attachRoot();

  const bodyObserver = new MutationObserver(() => {
    if (!rootEl || !rootEl.isConnected) attachRoot();
  });
  bodyObserver.observe(document.documentElement, { childList: true, subtree: true });

  // Periodic sweep catches comments that mount via internal React state
  // changes that don't bubble as childList mutations on the observed roots.
  const sweepInterval = window.setInterval(() => {
    if (!rootEl || !rootEl.isConnected) attachRoot();
    else scanWithin(rootEl);
  }, 3000);

  return () => {
    rootObserver?.disconnect();
    bodyObserver.disconnect();
    window.clearInterval(sweepInterval);
  };
}
