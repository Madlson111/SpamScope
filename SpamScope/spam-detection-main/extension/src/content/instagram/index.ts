import type { CommentPayload } from '../../shared/types';
import { readSettings, onSettingsChanged } from '../../shared/settings';
import { startScanner, type PlatformAdapter } from '../shared/scanner';

/**
 * Instagram obfuscates class names on every deploy, so we avoid hash classes
 * entirely and rely on stable semantics:
 *   - A comment is a <ul> item with exactly one `<h3>` (username link) and
 *     a following span with the text, inside the post/reel modal.
 *   - The `role="dialog"` wrapper is the mount point for posts; the reel page
 *     uses an <article> with `role="presentation"`.
 *
 * If Instagram ships a structural change, the adapter degrades to "no comments
 * found" rather than misclassifying non-comment nodes.
 */

const COMMENT_SELECTOR = 'ul[role="list"] li, div[role="button"] > div > span[dir="auto"]';

const COMMENT_ITEM_SELECTOR = 'ul[role="list"] > li, ul[role="list"] ul > li';

function findUsernameAndText(el: HTMLElement): { username?: string; text: string } | null {
  // Typical structure: <li> … <h3><a>username</a></h3> <span dir="auto">text</span> …
  const usernameEl = el.querySelector<HTMLElement>('h3 a, a[role="link"]');
  const textSpan = el.querySelector<HTMLElement>('span[dir="auto"]:not(h3 span)');

  if (!textSpan) return null;
  const text = (textSpan.innerText ?? textSpan.textContent ?? '').trim().replace(/\s+/g, ' ');
  if (!text) return null;

  // Skip UI strings like "Reply" or "View replies".
  if (/^(reply|view( all)? repl|hide repl|see translation|translated from)/i.test(text)) {
    return null;
  }

  const username = (usernameEl?.innerText ?? usernameEl?.textContent ?? '').trim() || undefined;
  return { username, text };
}

function stableId(username: string | undefined, text: string): string {
  return `ig:${username ?? 'anon'}:${text.slice(0, 80)}`;
}

const adapter: PlatformAdapter = {
  platform: 'instagram',
  rootSelectors: [
    'div[role="dialog"]',
    'article[role="presentation"]',
    'main[role="main"]',
    '#react-root',
  ],
  commentSelector: COMMENT_ITEM_SELECTOR,
  extract(el): CommentPayload | null {
    // Only consider LIs that look like a real comment row (contain both a
    // username link and a text span). This also filters the "Load more" button
    // that Instagram renders as a sibling <li>.
    if (!el.querySelector('h3 a, a[role="link"]')) return null;
    if (!el.querySelector('span[dir="auto"]')) return null;

    const parsed = findUsernameAndText(el);
    if (!parsed) return null;
    return {
      id: stableId(parsed.username, parsed.text),
      text: parsed.text,
      username: parsed.username,
    };
  },
};

async function boot(): Promise<void> {
  let settings = await readSettings();
  const enabled = (): boolean => settings.enabled && settings.instagramEnabled;
  startScanner(adapter, { isEnabled: enabled });
  onSettingsChanged((next) => {
    settings = next;
  });
  // Quiet the unused selector warning; kept for docs / future use.
  void COMMENT_SELECTOR;
}

void boot();
