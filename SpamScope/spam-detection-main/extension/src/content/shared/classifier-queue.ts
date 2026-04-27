import type {
  ClassifyRequestMessage,
  ClassifyResponseMessage,
  CommentPayload,
  Platform,
  Verdict,
} from '../../shared/types';

/**
 * Debounces newly-seen comments, sends them as a single batch to the background
 * service worker, then fans verdicts back out to per-comment callbacks.
 *
 * We batch in the content script (not the background) because each content script
 * knows which comments it currently has mounted; the background just relays to the
 * backend. Debouncing also naturally handles the torrent of mutations YouTube
 * produces on initial comments-expand.
 */

export interface QueuedComment {
  payload: CommentPayload;
  resolve: (verdict: Verdict) => void;
  reject: (err: Error) => void;
}

const DEBOUNCE_MS = 350;
const MAX_BATCH = 40;

export class ClassifierQueue {
  private readonly platform: Platform;
  private readonly pending = new Map<string, QueuedComment>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(platform: Platform) {
    this.platform = platform;
  }

  classify(payload: CommentPayload): Promise<Verdict> {
    const existing = this.pending.get(payload.id);
    if (existing) {
      return new Promise((resolve, reject) => {
        const originalResolve = existing.resolve;
        const originalReject = existing.reject;
        existing.resolve = (v) => {
          originalResolve(v);
          resolve(v);
        };
        existing.reject = (e) => {
          originalReject(e);
          reject(e);
        };
      });
    }

    return new Promise<Verdict>((resolve, reject) => {
      this.pending.set(payload.id, { payload, resolve, reject });
      this.scheduleFlush();
    });
  }

  private scheduleFlush(): void {
    if (this.pending.size >= MAX_BATCH) {
      this.flushNow();
      return;
    }
    if (this.flushTimer !== null) return;
    this.flushTimer = setTimeout(() => this.flushNow(), DEBOUNCE_MS);
  }

  private flushNow(): void {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.pending.size === 0) return;

    const batch = Array.from(this.pending.values()).slice(0, MAX_BATCH);
    for (const q of batch) this.pending.delete(q.payload.id);

    const msg: ClassifyRequestMessage = {
      type: 'classify',
      platform: this.platform,
      comments: batch.map((q) => q.payload),
    };

    chrome.runtime.sendMessage(msg, (resp: ClassifyResponseMessage | undefined) => {
      if (chrome.runtime.lastError || !resp) {
        const err = new Error(chrome.runtime.lastError?.message ?? 'No response from background');
        for (const q of batch) q.reject(err);
        return;
      }
      if (resp.error) {
        const err = new Error(resp.error);
        for (const q of batch) q.reject(err);
        return;
      }
      const byId = new Map(resp.results.map((v) => [v.id, v]));
      for (const q of batch) {
        const verdict = byId.get(q.payload.id);
        if (verdict) q.resolve(verdict);
        else q.reject(new Error(`No verdict for comment ${q.payload.id}`));
      }
    });

    // More arrived while we were packaging — keep draining.
    if (this.pending.size > 0) this.scheduleFlush();
  }
}
