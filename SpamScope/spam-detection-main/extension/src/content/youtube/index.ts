import type { CommentPayload } from '../../shared/types';
import { readSettings, onSettingsChanged } from '../../shared/settings';
import { startScanner, type PlatformAdapter } from '../shared/scanner';

/**
 * YouTube renders comments (top-level and replies) as <ytd-comment-view-model>
 * or the legacy <ytd-comment-renderer>. Both hold author + text under stable
 * ids we can extract cheaply.
 *
 * The element id attribute is reused across virtualization, so we compose a
 * stable key from author + trimmed text rather than relying on it.
 */

const COMMENT_SELECTOR = [
  'ytd-comment-view-model',
  'ytd-comment-renderer',
  'ytd-comment-thread-renderer #comment',
].join(', ');

function readText(el: HTMLElement): string {
  const contentEl = el.querySelector<HTMLElement>(
    '#content-text, yt-formatted-string#content-text, yt-attributed-string#content-text',
  );
  const raw = (contentEl?.innerText ?? contentEl?.textContent ?? '').trim();
  return raw.replace(/\s+/g, ' ');
}

function readAuthor(el: HTMLElement): string | undefined {
  const authorEl = el.querySelector<HTMLElement>('#author-text, #author-text span');
  const name = (authorEl?.innerText ?? authorEl?.textContent ?? '').trim();
  return name || undefined;
}

function stableId(el: HTMLElement, author: string | undefined, text: string): string {
  const nativeId = el.getAttribute('id') ?? '';
  return `yt:${author ?? 'anon'}:${nativeId}:${text.slice(0, 80)}`;
}

const adapter: PlatformAdapter = {
  platform: 'youtube',
  rootSelectors: ['ytd-comments#comments', '#comments', 'ytd-comments'],
  commentSelector: COMMENT_SELECTOR,
  extract(el): CommentPayload | null {
    const text = readText(el);
    if (!text) return null;
    const username = readAuthor(el);
    return { id: stableId(el, username, text), text, username };
  },
};

async function boot(): Promise<void> {
  let settings = await readSettings();
  const enabled = (): boolean => settings.enabled && settings.youtubeEnabled;
  startScanner(adapter, { isEnabled: enabled });
  onSettingsChanged((next) => {
    settings = next;
  });
}

void boot();
