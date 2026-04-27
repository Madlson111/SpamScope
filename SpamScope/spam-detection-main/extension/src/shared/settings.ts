import type { SettingsPayload } from './types';

export const DEFAULT_SETTINGS: SettingsPayload = {
  enabled: true,
  backendUrl: 'http://localhost:5001',
  youtubeEnabled: true,
  instagramEnabled: true,
  /** Match the backend bands so the UI matches the server verdict. */
  hideThreshold: 0.8,
  warnThreshold: 0.45,
};

const STORAGE_KEY = 'spamscope.settings';

export async function readSettings(): Promise<SettingsPayload> {
  const stored = await chrome.storage.sync.get(STORAGE_KEY);
  const raw = stored[STORAGE_KEY] as Partial<SettingsPayload> | undefined;
  return { ...DEFAULT_SETTINGS, ...(raw ?? {}) };
}

export async function writeSettings(patch: Partial<SettingsPayload>): Promise<SettingsPayload> {
  const next = { ...(await readSettings()), ...patch };
  await chrome.storage.sync.set({ [STORAGE_KEY]: next });
  return next;
}

export function onSettingsChanged(listener: (settings: SettingsPayload) => void): () => void {
  const handler = (
    changes: { [key: string]: chrome.storage.StorageChange },
    area: chrome.storage.AreaName,
  ): void => {
    if (area !== 'sync' || !changes[STORAGE_KEY]) return;
    const next = { ...DEFAULT_SETTINGS, ...((changes[STORAGE_KEY].newValue ?? {}) as Partial<SettingsPayload>) };
    listener(next);
  };
  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}
