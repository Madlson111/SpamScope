export type Platform = 'youtube' | 'instagram';

export type VerdictLabel = 'spam' | 'maybe-spam' | 'clean';

export interface CommentPayload {
  id: string;
  text: string;
  username?: string;
}

export interface Verdict {
  id: string;
  label: VerdictLabel;
  confidence: number;
  reason: string;
}

export interface ClassifyRequestMessage {
  type: 'classify';
  platform: Platform;
  comments: CommentPayload[];
}

export interface ClassifyResponseMessage {
  type: 'classify:response';
  results: Verdict[];
  error?: string;
}

export interface StatsUpdateMessage {
  type: 'stats:update';
  platform: Platform;
  hidden: number;
  warned: number;
  scanned: number;
}

export interface GetSettingsMessage {
  type: 'settings:get';
}

export interface SettingsPayload {
  enabled: boolean;
  backendUrl: string;
  youtubeEnabled: boolean;
  instagramEnabled: boolean;
  hideThreshold: number;
  warnThreshold: number;
}

export interface SettingsResponseMessage {
  type: 'settings:response';
  settings: SettingsPayload;
}

export type ExtensionMessage =
  | ClassifyRequestMessage
  | ClassifyResponseMessage
  | StatsUpdateMessage
  | GetSettingsMessage
  | SettingsResponseMessage;
