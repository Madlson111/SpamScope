import { readSettings, writeSettings } from '../shared/settings';
import { readStats, resetStats } from '../shared/stats';

function q<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} not found in popup`);
  return el as T;
}

async function refreshStats(): Promise<void> {
  const stats = await readStats();
  const totalHidden = stats.youtube.hidden + stats.instagram.hidden;
  const totalWarned = stats.youtube.warned + stats.instagram.warned;
  const totalScanned = stats.youtube.scanned + stats.instagram.scanned;
  q<HTMLSpanElement>('stat-hidden').textContent = String(totalHidden);
  q<HTMLSpanElement>('stat-warned').textContent = String(totalWarned);
  q<HTMLSpanElement>('stat-scanned').textContent = String(totalScanned);
}

async function init(): Promise<void> {
  const settings = await readSettings();

  const enabled = q<HTMLInputElement>('toggle-enabled');
  const yt = q<HTMLInputElement>('toggle-yt');
  const ig = q<HTMLInputElement>('toggle-ig');
  const url = q<HTMLInputElement>('backend-url');
  const status = q<HTMLParagraphElement>('backend-status');
  const save = q<HTMLButtonElement>('save-backend');
  const reset = q<HTMLButtonElement>('reset-stats');

  enabled.checked = settings.enabled;
  yt.checked = settings.youtubeEnabled;
  ig.checked = settings.instagramEnabled;
  url.value = settings.backendUrl;

  enabled.addEventListener('change', () => {
    void writeSettings({ enabled: enabled.checked });
  });
  yt.addEventListener('change', () => {
    void writeSettings({ youtubeEnabled: yt.checked });
  });
  ig.addEventListener('change', () => {
    void writeSettings({ instagramEnabled: ig.checked });
  });

  save.addEventListener('click', async () => {
    const value = url.value.trim();
    if (!/^https?:\/\//i.test(value)) {
      status.textContent = 'URL must start with http:// or https://';
      status.classList.add('error');
      return;
    }
    await writeSettings({ backendUrl: value.replace(/\/$/, '') });
    status.textContent = 'Saved.';
    status.classList.remove('error');
  });

  reset.addEventListener('click', async () => {
    await resetStats();
    await refreshStats();
  });

  await refreshStats();
  // Live refresh while popup is open.
  const interval = window.setInterval(refreshStats, 2000);
  window.addEventListener('beforeunload', () => window.clearInterval(interval));
}

void init();
