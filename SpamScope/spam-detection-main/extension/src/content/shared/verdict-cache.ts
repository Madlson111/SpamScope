import type { Verdict } from '../../shared/types';

/**
 * Per-tab in-memory LRU so comments that re-render (scroll, virtualization) aren't
 * re-classified. Keyed by the comment *text hash*, not the platform-assigned id,
 * because Instagram recycles ids across modal reopens.
 */
const MAX_ENTRIES = 2000;

export class VerdictCache {
  private readonly map = new Map<string, Verdict>();

  get(key: string): Verdict | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    // Refresh recency.
    this.map.delete(key);
    this.map.set(key, hit);
    return hit;
  }

  set(key: string, verdict: Verdict): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, verdict);
    if (this.map.size > MAX_ENTRIES) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
  }
}

/**
 * FNV-1a 32-bit hash of the trimmed, normalized comment text. Collisions here only
 * cause a missed cache hit, which is a performance issue and not a correctness one.
 */
export function commentKey(text: string): string {
  const normalized = text.trim().replace(/\s+/g, ' ').toLowerCase();
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `c_${(hash >>> 0).toString(16)}`;
}
