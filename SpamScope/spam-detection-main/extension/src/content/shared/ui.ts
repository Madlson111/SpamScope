import type { Verdict } from '../../shared/types';

/** Marker attributes so we don't process the same node twice. */
const PROCESSED_ATTR = 'data-spamscope-state';
const VERDICT_ATTR = 'data-spamscope-verdict';

export type AppliedState = 'hidden' | 'warned' | 'clean' | 'error';

function ensureStyleSheetInjected(): void {
  if (document.getElementById('spamscope-styles')) return;
  const link = document.createElement('link');
  link.id = 'spamscope-styles';
  link.rel = 'stylesheet';
  link.href = chrome.runtime.getURL('src/content/shared/styles.css');
  (document.head ?? document.documentElement).appendChild(link);
}

export function markProcessed(el: HTMLElement, state: AppliedState, verdictId?: string): void {
  el.setAttribute(PROCESSED_ATTR, state);
  if (verdictId !== undefined) el.setAttribute(VERDICT_ATTR, verdictId);
}

export function isProcessed(el: HTMLElement): boolean {
  return el.hasAttribute(PROCESSED_ATTR);
}

export function getState(el: HTMLElement): AppliedState | null {
  return (el.getAttribute(PROCESSED_ATTR) as AppliedState | null) ?? null;
}

function ensurePlaceholder(el: HTMLElement, reason: string): HTMLElement {
  const existing = el.previousElementSibling as HTMLElement | null;
  if (existing?.classList.contains('spamscope-placeholder')) {
    existing.setAttribute('data-reason', reason);
    return existing;
  }
  const placeholder = document.createElement('div');
  placeholder.className = 'spamscope-placeholder';
  placeholder.textContent = 'Hidden by SpamScope — click to show';
  placeholder.setAttribute('data-reason', reason);
  placeholder.addEventListener(
    'click',
    () => {
      el.classList.remove('spamscope-hidden');
      placeholder.remove();
    },
    { once: true },
  );
  el.parentElement?.insertBefore(placeholder, el);
  return placeholder;
}

function wrapWithWarning(el: HTMLElement, reason: string): void {
  if (el.querySelector(':scope > .spamscope-warn-banner')) return;

  el.classList.add('spamscope-warn');

  // Move existing children into a blurred wrapper.
  const body = document.createElement('div');
  body.className = 'spamscope-warn-body';
  while (el.firstChild) body.appendChild(el.firstChild);

  const banner = document.createElement('div');
  banner.className = 'spamscope-warn-banner';
  banner.setAttribute('role', 'button');
  banner.setAttribute('tabindex', '0');
  banner.innerHTML =
    '<span>This comment may be spam. ' +
    (reason ? `<em style="opacity:.85">${escapeHtml(reason)}</em> ` : '') +
    '</span><span class="spamscope-warn-banner-action">Show anyway</span>';

  const reveal = (): void => {
    el.classList.add('spamscope-revealed');
    banner.remove();
  };
  banner.addEventListener('click', reveal);
  banner.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      reveal();
    }
  });

  el.appendChild(banner);
  el.appendChild(body);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Applies the verdict's visual treatment. Idempotent — safe to call multiple times. */
export function applyVerdict(el: HTMLElement, verdict: Verdict): AppliedState {
  ensureStyleSheetInjected();

  const previous = getState(el);
  if (previous === 'hidden' && verdict.label === 'spam') return 'hidden';
  if (previous === 'warned' && verdict.label === 'maybe-spam') return 'warned';

  if (verdict.label === 'spam') {
    el.classList.add('spamscope-hidden');
    ensurePlaceholder(el, verdict.reason);
    markProcessed(el, 'hidden', verdict.id);
    return 'hidden';
  }
  if (verdict.label === 'maybe-spam') {
    wrapWithWarning(el, verdict.reason);
    markProcessed(el, 'warned', verdict.id);
    return 'warned';
  }
  markProcessed(el, 'clean', verdict.id);
  return 'clean';
}
