import type { Platform } from './types';

export interface SessionStats {
  youtube: { hidden: number; warned: number; scanned: number };
  instagram: { hidden: number; warned: number; scanned: number };
}

const STORAGE_KEY = 'spamscope.stats';

export const EMPTY_STATS: SessionStats = {
  youtube: { hidden: 0, warned: 0, scanned: 0 },
  instagram: { hidden: 0, warned: 0, scanned: 0 },
};

export async function readStats(): Promise<SessionStats> {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const raw = stored[STORAGE_KEY] as Partial<SessionStats> | undefined;
  return {
    youtube: { ...EMPTY_STATS.youtube, ...(raw?.youtube ?? {}) },
    instagram: { ...EMPTY_STATS.instagram, ...(raw?.instagram ?? {}) },
  };
}

export async function incrementStats(
  platform: Platform,
  patch: { hidden?: number; warned?: number; scanned?: number },
): Promise<SessionStats> {
  const current = await readStats();
  const bucket = current[platform];
  const next: SessionStats = {
    ...current,
    [platform]: {
      hidden: bucket.hidden + (patch.hidden ?? 0),
      warned: bucket.warned + (patch.warned ?? 0),
      scanned: bucket.scanned + (patch.scanned ?? 0),
    },
  };
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
  return next;
}

export async function resetStats(): Promise<SessionStats> {
  await chrome.storage.local.set({ [STORAGE_KEY]: EMPTY_STATS });
  return EMPTY_STATS;
}
