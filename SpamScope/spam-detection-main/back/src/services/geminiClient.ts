import { GoogleGenerativeAI, SchemaType, type ResponseSchema } from '@google/generative-ai';
import type { RawComment, SpamCategory, SentimentLabel } from '../types/index.js';

function getGenAI(): GoogleGenerativeAI {
  const key = process.env.GEMINI_API_KEY ?? '';
  return new GoogleGenerativeAI(key);
}

// Smaller batches reduce prompt tokens per request (at the cost of more requests).
const BATCH_SIZE = Number(process.env.GEMINI_BATCH_SIZE ?? 25);
const MAX_RETRIES = 3;
const DEFAULT_RETRY_BASE_MS = 1000;
const MAX_CHARS_PER_COMMENT = Number(process.env.GEMINI_MAX_COMMENT_CHARS ?? 320);

export interface GeminiCommentClassification {
  isSpam: boolean;
  spamCategory: SpamCategory | null;
  sentiment: SentimentLabel | null;
}

const classificationSchema: ResponseSchema = {
  type: SchemaType.ARRAY,
  items: {
    type: SchemaType.OBJECT,
    properties: {
      index: { type: SchemaType.NUMBER, description: 'Zero-based index of the comment in the input array' },
      isSpam: { type: SchemaType.BOOLEAN, description: 'True if the comment is spam' },
      spamCategory: {
        type: SchemaType.STRING,
        format: 'enum',
        description: 'Category of spam. Null if not spam.',
        nullable: true,
        enum: ['Phishing Links', 'Bot Chains', 'Self-Promotion'],
      },
      sentiment: {
        type: SchemaType.STRING,
        format: 'enum',
        description: 'Sentiment of the comment. Only set for non-spam (genuine) comments. Null if spam.',
        nullable: true,
        enum: ['positive', 'negative', 'neutral'],
      },
    },
    required: ['index', 'isSpam', 'spamCategory', 'sentiment'],
  },
};

const SYSTEM_PROMPT = `You are a social media spam detection expert. Analyze each comment and classify it.

Return STRICT JSON ONLY matching the response schema.

If spam: set isSpam=true, sentiment=null, spamCategory ∈ {"Phishing Links","Bot Chains","Self-Promotion"}.
Crypto/NFT/trading scams/promos => "Self-Promotion".
If not spam: set isSpam=false, spamCategory=null, sentiment ∈ {"positive","negative","neutral"}.`;

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type GeminiFetchErrorLike = {
  status?: number;
  statusText?: string;
  message?: string;
  errorDetails?: unknown;
};

function isGeminiFetchErrorLike(err: unknown): err is GeminiFetchErrorLike {
  return typeof err === 'object' && err !== null;
}

function parseRetryDelayMs(err: GeminiFetchErrorLike): number | null {
  const details = err.errorDetails;
  if (!Array.isArray(details)) return null;
  const retry = details.find(
    (d) => d && typeof d === 'object' && '@type' in (d as Record<string, unknown>) &&
      (d as Record<string, unknown>)['@type'] === 'type.googleapis.com/google.rpc.RetryInfo',
  ) as Record<string, unknown> | undefined;
  if (!retry) return null;
  const raw = retry.retryDelay;
  if (typeof raw !== 'string') return null;
  const m = raw.trim().match(/^(\d+)\s*s$/i);
  if (!m) return null;
  const sec = Number(m[1]);
  if (!Number.isFinite(sec) || sec <= 0) return null;
  return sec * 1000;
}

function buildGeminiErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (isGeminiFetchErrorLike(err)) {
    const status = typeof err.status === 'number' ? err.status : null;
    const st = typeof err.statusText === 'string' ? err.statusText : null;
    const msg = typeof err.message === 'string' ? err.message : null;
    return [status ? String(status) : null, st, msg].filter(Boolean).join(' ');
  }
  return 'Gemini request failed';
}

function normalizeForPrompt(text: string): string {
  const raw = text.replace(/\s+/g, ' ').trim();
  if (raw.length <= MAX_CHARS_PER_COMMENT) return raw;
  // Keep the beginning (usually contains links/keywords) and a small tail (sometimes has CTA).
  const head = raw.slice(0, Math.max(40, MAX_CHARS_PER_COMMENT - 40));
  const tail = raw.slice(-40);
  return `${head}…${tail}`;
}

async function classifyBatch(
  comments: { index: number; text: string; username: string }[],
): Promise<GeminiCommentClassification[]> {
  const model = getGenAI().getGenerativeModel({
    model: 'gemini-2.0-flash',
    systemInstruction: SYSTEM_PROMPT,
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: classificationSchema,
      temperature: 0.1,
    },
  });

  // Compact prompt: only what the model needs (index + text). Username adds tokens, low signal.
  const prompt = JSON.stringify(
    comments.map((c) => ({ i: c.index, t: normalizeForPrompt(c.text) })),
  );

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const result = await model.generateContent(prompt);
      const text = result.response.text();
      const parsed: Array<{
        index: number;
        isSpam: boolean;
        spamCategory: SpamCategory | null;
        sentiment: SentimentLabel | null;
      }> = JSON.parse(text);

      const classifications: GeminiCommentClassification[] = comments.map((c) => {
        const match = parsed.find((p) => p.index === c.index);
        if (!match) {
          return { isSpam: false, spamCategory: null, sentiment: 'neutral' };
        }
        return {
          isSpam: match.isSpam,
          spamCategory: match.isSpam ? match.spamCategory : null,
          sentiment: match.isSpam ? null : (match.sentiment ?? 'neutral'),
        };
      });

      return classifications;
    } catch (err) {
      console.error(`Gemini batch attempt ${attempt}/${MAX_RETRIES} failed:`, err);
      const msg = buildGeminiErrorMessage(err);
      if (isGeminiFetchErrorLike(err) && err.status === 429) {
        // If your project has 0 quota, retries are pointless: surface an actionable message.
        if (/limit:\s*0\b/i.test(msg) || /quota exceeded.*limit:\s*0/i.test(msg)) {
          throw new Error(
            'Gemini quota is 0 for this project/key. Enable billing / request quota in Google AI Studio, or use an API key from a project with Gemini API enabled.',
          );
        }
      }

      if (attempt < MAX_RETRIES) {
        const retryDelay = isGeminiFetchErrorLike(err) ? parseRetryDelayMs(err) : null;
        const backoff = DEFAULT_RETRY_BASE_MS * Math.pow(2, attempt - 1);
        const waitMs = Math.max(retryDelay ?? 0, backoff);
        // small jitter to avoid thundering herd
        const jitter = Math.floor(Math.random() * 250);
        await sleep(waitMs + jitter);
      } else {
        throw new Error(`Gemini classification failed: ${msg}`);
      }
    }
  }

  throw new Error('Gemini classification failed after all retries');
}

export async function classifyCommentsWithGemini(
  comments: RawComment[],
  onBatch?: (batchIndex: number, totalBatches: number) => void,
): Promise<GeminiCommentClassification[]> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const allClassifications: GeminiCommentClassification[] = new Array(comments.length);
  const batches: { index: number; text: string; username: string }[][] = [];

  for (let i = 0; i < comments.length; i += BATCH_SIZE) {
    const batch = comments.slice(i, i + BATCH_SIZE).map((c, j) => ({
      index: i + j,
      text: c.text,
      username: c.username,
    }));
    batches.push(batch);
  }

  const totalBatches = batches.length;
  for (let b = 0; b < batches.length; b++) {
    const batch = batches[b];
    onBatch?.(b, totalBatches);
    const results = await classifyBatch(batch);
    for (let j = 0; j < results.length; j++) {
      allClassifications[batch[j].index] = results[j];
    }
  }

  return allClassifications;
}
