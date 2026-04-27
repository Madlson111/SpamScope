import { ApifyClient } from 'apify-client';
import type { Platform, RawComment } from '../types/index.js';

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';

/** YouTube / scrapers sometimes omit body text (e.g. moderated); Mongoose requires non-empty strings. */
export const PLACEHOLDER_COMMENT_TEXT = '[no text]';

function toRawComment(username: unknown, text: unknown, timestamp: unknown): RawComment {
  const u = typeof username === 'string' ? username.trim() : '';
  const t = typeof text === 'string' ? text.trim() : '';
  const ts =
    typeof timestamp === 'string' && timestamp.trim().length > 0
      ? timestamp.trim()
      : new Date().toISOString();
  return {
    username: u.length > 0 ? u : 'unknown',
    text: t.length > 0 ? t : PLACEHOLDER_COMMENT_TEXT,
    timestamp: ts,
  };
}

function getYouTubeApiKey(): string {
  return process.env.YOUTUBE_API_KEY ?? '';
}

function getApifyToken(): string {
  return process.env.APIFY_API_TOKEN ?? '';
}

function extractYouTubeVideoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?.*v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
}

interface YouTubeCommentResource {
  id: string;
  snippet: {
    authorDisplayName: string;
    textDisplay: string;
    publishedAt: string;
  };
}

interface YouTubeCommentThread {
  snippet: {
    totalReplyCount?: number;
    topLevelComment: YouTubeCommentResource;
  };
}

interface YouTubeApiResponse {
  items?: YouTubeCommentThread[];
  nextPageToken?: string;
  error?: { message: string; code: number };
}

interface YouTubeCommentsListResponse {
  items?: YouTubeCommentResource[];
  nextPageToken?: string;
  error?: { message: string; code: number };
}

/** Direct replies to a top-level comment (first level only; not nested reply chains). */
async function fetchYouTubeFirstLevelReplies(
  parentCommentId: string,
  apiKey: string,
  maxReplies: number,
): Promise<RawComment[]> {
  const out: RawComment[] = [];
  let replyPageToken: string | undefined;

  while (out.length < maxReplies) {
    const params = new URLSearchParams({
      part: 'snippet',
      parentId: parentCommentId,
      maxResults: '100',
      textFormat: 'plainText',
      key: apiKey,
    });
    if (replyPageToken) params.set('pageToken', replyPageToken);

    const res = await fetch(`${YOUTUBE_API_BASE}/comments?${params}`);
    const data: YouTubeCommentsListResponse = await res.json();

    if (!res.ok || data.error) {
      const msg = data.error?.message ?? `YouTube API responded with ${res.status}`;
      throw new Error(`YouTube API error (comments.list): ${msg}`);
    }

    const items = data.items ?? [];
    for (const item of items) {
      const s = item.snippet;
      out.push(toRawComment(s.authorDisplayName, s.textDisplay, s.publishedAt));
      if (out.length >= maxReplies) return out;
    }

    replyPageToken = data.nextPageToken;
    if (!replyPageToken) break;
  }

  return out;
}

async function fetchYouTubeComments(url: string, maxComments: number): Promise<RawComment[]> {
  const videoId = extractYouTubeVideoId(url);
  if (!videoId) {
    throw new Error(`Could not extract video ID from URL: ${url}`);
  }
  const apiKey = getYouTubeApiKey();
  if (!apiKey) {
    throw new Error('YOUTUBE_API_KEY is not configured');
  }

  const comments: RawComment[] = [];
  let pageToken: string | undefined;

  while (comments.length < maxComments) {
    const params = new URLSearchParams({
      part: 'snippet',
      videoId,
      maxResults: '100',
      order: 'relevance',
      textFormat: 'plainText',
      key: apiKey,
    });
    if (pageToken) params.set('pageToken', pageToken);

    const res = await fetch(`${YOUTUBE_API_BASE}/commentThreads?${params}`);
    const data: YouTubeApiResponse = await res.json();

    if (!res.ok || data.error) {
      const msg = data.error?.message ?? `YouTube API responded with ${res.status}`;
      throw new Error(`YouTube API error: ${msg}`);
    }

    if (!data.items || data.items.length === 0) break;

    for (const thread of data.items) {
      if (comments.length >= maxComments) break;

      const top = thread.snippet.topLevelComment;
      const topSnippet = top.snippet;
      comments.push(toRawComment(topSnippet.authorDisplayName, topSnippet.textDisplay, topSnippet.publishedAt));

      const replyTotal = thread.snippet.totalReplyCount ?? 0;
      if (replyTotal > 0 && top.id && comments.length < maxComments) {
        const remaining = maxComments - comments.length;
        const replies = await fetchYouTubeFirstLevelReplies(top.id, apiKey, remaining);
        comments.push(...replies);
      }
    }

    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }

  return comments.slice(0, maxComments);
}

// ── Instagram via Apify ──

/** Apify expects `/p/` for feed posts and `/reel/` (singular) for reels — not `/p/` for reel shortcodes. */
function normalizeInstagramMediaUrl(raw: string): string {
  const url = raw.trim().startsWith('http') ? raw.trim() : `https://${raw.trim()}`;

  const post = url.match(/(?:https?:\/\/)?(?:www\.)?instagram\.com\/p\/([a-zA-Z0-9_-]+)/i);
  if (post) return `https://www.instagram.com/p/${post[1]}`;

  const reelSingular = url.match(/(?:https?:\/\/)?(?:www\.)?instagram\.com\/reel\/([a-zA-Z0-9_-]+)/i);
  if (reelSingular) return `https://www.instagram.com/reel/${reelSingular[1]}`;

  const reelsPlural = url.match(/(?:https?:\/\/)?(?:www\.)?instagram\.com\/reels\/([a-zA-Z0-9_-]+)/i);
  if (reelsPlural) return `https://www.instagram.com/reel/${reelsPlural[1]}`;

  throw new Error(`Could not extract Instagram post/reel from URL: ${raw}`);
}

function apifyRowUsername(row: Record<string, unknown>): unknown {
  const owner = row.owner;
  if (owner && typeof owner === 'object' && 'username' in owner) {
    return (owner as { username?: unknown }).username;
  }
  return row.ownerUsername ?? row.username ?? row.userUsername;
}

function pushApifyCommentTree(out: RawComment[], row: Record<string, unknown>): void {
  const textRaw = row.text;
  const text = typeof textRaw === 'string' ? textRaw.trim() : '';
  if (text.length > 0) {
    out.push(toRawComment(apifyRowUsername(row), textRaw, row.timestamp));
  }

  const replies = row.replies;
  if (!Array.isArray(replies)) return;
  for (const reply of replies) {
    if (reply && typeof reply === 'object') {
      pushApifyCommentTree(out, reply as Record<string, unknown>);
    }
  }
}

async function fetchInstagramComments(url: string, maxComments: number): Promise<RawComment[]> {
  const token = getApifyToken();
  if (!token) {
    throw new Error('APIFY_API_TOKEN is not configured');
  }

  const postUrl = normalizeInstagramMediaUrl(url);
  const client = new ApifyClient({ token });

  const run = await client.actor('apify/instagram-comment-scraper').call(
    {
      directUrls: [postUrl],
      resultsLimit: Math.max(1, maxComments),
    },
    { waitSecs: 120 },
  );

  if (!run.defaultDatasetId) {
    throw new Error('Apify run completed but produced no dataset');
  }

  const listCap = Math.min(10_000, Math.max(maxComments * 4, maxComments + 100));
  const { items } = await client.dataset(run.defaultDatasetId).listItems({ limit: listCap });
  const comments: RawComment[] = [];

  for (const item of items as Record<string, unknown>[]) {
    if (!item || typeof item !== 'object') continue;

    const nested = item.comments;
    if (Array.isArray(nested)) {
      for (const c of nested) {
        if (c && typeof c === 'object') {
          pushApifyCommentTree(comments, c as Record<string, unknown>);
        }
      }
      continue;
    }

    pushApifyCommentTree(comments, item);
  }

  return comments.slice(0, maxComments);
}

// ── Mock fallback for platforms without API integration ──

const SPAM_TEMPLATES = [
  'Check out my crypto! 🚀💰',
  'FREE MONEY http://scam.link',
  'DM me for passive income!!!',
  '🎯 Best investment ever https://x.co/abc',
  'Join our Telegram 🔥',
  'Earn 10x in 24h 💎',
  'Link in bio!!!',
  'http://bit.ly/free-crypto',
  'DM for details 🚀🚀🚀',
  'Passive income guaranteed!!!',
  'Crypto giveaway!!!',
  'Follow me for more 💰',
];

const NORMAL_TEMPLATES = [
  'This is exactly what I needed, thanks for sharing!',
  'Great video, really enjoyed it. Subscribed!',
  'Could you explain the part around 5:30 again?',
  'Honestly not sure I agree with this take but interesting perspective.',
  'The editing on this is so clean, well done.',
  'Waiting for part 2!',
  'This helped me so much, you have no idea.',
  'First comment! Love your content.',
  'Anyone else watching this in 2025?',
  'Quality content as always.',
  'Respect for putting this out there.',
  'Still relevant years later.',
];

const SPAM_USERNAMES = ['crypto_king_99', 'earn_fast_2025', 'link_bio', 'dm_me_cash', 'passive_income_bot'];
const NORMAL_USERNAMES = ['alex_thoughts', 'sarah_m', 'dev_john', 'curious_cat', 'random_user_42', 'fan_123', 'viewer_99'];

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function addHours(base: Date, hours: number): Date {
  const d = new Date(base);
  d.setHours(d.getHours() + hours);
  return d;
}

function generateMockComments(maxComments: number): RawComment[] {
  const upper = Math.min(maxComments, 400);
  const low = Math.min(80, upper);
  const high = Math.max(low, upper);
  const count = randomInt(low, high);
  const spamCount = Math.floor(count * 0.35);
  const normalCount = count - spamCount;

  const baseTime = new Date();
  baseTime.setHours(0, 0, 0, 0);

  const comments: RawComment[] = [];
  const spamUsernamesPool = [...SPAM_USERNAMES];
  for (let i = 0; i < 15; i++) {
    spamUsernamesPool.push(`spammer_${i}`);
  }

  for (let i = 0; i < spamCount; i++) {
    const hour = i < spamCount * 0.6 ? randomInt(2, 4) : randomInt(0, 23);
    comments.push({
      username: pick(spamUsernamesPool),
      text: pick(SPAM_TEMPLATES),
      timestamp: addHours(baseTime, hour).toISOString(),
    });
  }

  for (let i = 0; i < normalCount; i++) {
    comments.push({
      username: pick(NORMAL_USERNAMES),
      text: pick(NORMAL_TEMPLATES),
      timestamp: addHours(baseTime, randomInt(0, 23)).toISOString(),
    });
  }

  for (let i = comments.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [comments[i], comments[j]] = [comments[j], comments[i]];
  }

  return comments;
}

// ── Main export ──

export async function fetchComments(
  url: string,
  platform: Platform,
  maxComments: number,
): Promise<RawComment[]> {
  if (platform === 'youtube') {
    return fetchYouTubeComments(url, maxComments);
  }

  if (platform === 'instagram') {
    if (getApifyToken()) {
      return fetchInstagramComments(url, maxComments);
    }
    console.warn('APIFY_API_TOKEN not set, using mock comments for Instagram');
    return generateMockComments(maxComments);
  }

  console.warn(`No real API for ${platform}, using mock comments`);
  return generateMockComments(maxComments);
}
