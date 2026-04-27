import axios from 'axios';
import type { AnalysisResult, AnalysisStreamProgress, AnalysisMode } from '../types';

const baseURL = import.meta.env.VITE_API_URL ?? '/api';
const client = axios.create({
  baseURL,
  withCredentials: true,
});

export interface AnalyzeResponse extends AnalysisResult {
  cached?: boolean;
  /** Set when the analysis document was created/replaced (e.g. profile refresh). */
  _id?: string;
}

export interface UserInfo {
  id: string;
  email: string;
  name: string;
  historyCount: number;
  createdAt: string;
}

export interface HistoryEntry {
  analysisId: string;
  url: string;
  platform: string;
  cachedAt: string;
  maxComments?: number;
}

export interface HistoryResponse {
  history: HistoryEntry[];
}

export async function register(email: string, name: string, password: string): Promise<UserInfo> {
  const { data } = await client.post<UserInfo>('/auth/register', { email, name, password });
  return data;
}

export async function login(email: string, password: string): Promise<UserInfo> {
  const { data } = await client.post<UserInfo>('/auth/login', { email, password });
  return data;
}

export async function logout(): Promise<void> {
  await client.post('/auth/logout');
}

export async function getMe(): Promise<UserInfo | null> {
  try {
    const { data } = await client.get<UserInfo>('/auth/me');
    return data;
  } catch {
    return null;
  }
}

export async function analyzeUrl(
  url: string,
  forceRefresh = false,
  maxComments?: number,
  analysisMode: AnalysisMode = 'both',
): Promise<AnalyzeResponse> {
  const { data } = await client.post<AnalyzeResponse>('/analyze', {
    url,
    forceRefresh,
    analysisMode,
    ...(maxComments != null ? { maxComments } : {}),
  });
  return data;
}

export async function analyzeUrlStream(
  url: string,
  forceRefresh: boolean,
  onProgress: (p: AnalysisStreamProgress) => void,
  maxComments?: number,
  analysisMode: AnalysisMode = 'both',
): Promise<AnalyzeResponse> {
  const base = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');
  const streamUrl = `${base}/analyze/stream`;

  const response = await fetch(streamUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
      url,
      forceRefresh,
      analysisMode,
      ...(maxComments != null ? { maxComments } : {}),
    }),
  });

  const ct = response.headers.get('content-type') ?? '';
  if (!response.ok && ct.includes('application/json')) {
    const err = (await response.json().catch(() => ({}))) as { error?: string };
    throw Object.assign(new Error(err.error ?? 'Request failed'), {
      response: { data: err },
    });
  }

  if (!response.ok) {
    throw new Error('Request failed');
  }

  if (!response.body) {
    throw new Error('No response body');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';
    for (const block of blocks) {
      let event = 'message';
      const dataLines: string[] = [];
      for (const line of block.split('\n')) {
        if (line.startsWith('event: ')) event = line.slice(7).trim();
        else if (line.startsWith('data: ')) dataLines.push(line.slice(6));
      }
      if (dataLines.length === 0) continue;
      const payload = JSON.parse(dataLines.join('\n')) as unknown;
      if (event === 'progress') onProgress(payload as AnalysisStreamProgress);
      else if (event === 'complete') return payload as AnalyzeResponse;
      else if (event === 'error') {
        const err = payload as { error?: string };
        throw Object.assign(new Error(err.error ?? 'Analysis failed'), {
          response: { data: err },
        });
      }
    }
  }

  throw new Error('Stream ended without result');
}

export async function getHistory(): Promise<HistoryEntry[]> {
  const { data } = await client.get<HistoryResponse>('/me/history');
  return data.history;
}

export async function getAnalysisById(id: string): Promise<AnalysisResult> {
  const { data } = await client.get<AnalysisResult>(`/me/analyses/${id}`);
  return data;
}

export async function refreshAnalysis(id: string): Promise<AnalyzeResponse> {
  const { data } = await client.post<AnalyzeResponse>(`/me/analyses/${id}/refresh`);
  return data;
}
