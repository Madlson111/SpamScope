import OpenAI from 'openai';
import type { RawComment, SpamCategory, SentimentLabel } from '../types/index.js';

function getOpenAI(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY ?? '';
  return new OpenAI({ apiKey });
}

// Smaller batches reduce prompt tokens per request (at the cost of more requests).
const BATCH_SIZE = Number(process.env.OPENAI_BATCH_SIZE ?? 25);
const MAX_RETRIES = 3;
const DEFAULT_RETRY_BASE_MS = 1000;
const MAX_CHARS_PER_COMMENT = Number(process.env.OPENAI_MAX_COMMENT_CHARS ?? 320);
const MODEL = process.env.OPENAI_MODEL ?? 'gpt-4o-mini';

export interface OpenAiCommentClassification {
  isSpam: boolean;
  spamCategory: SpamCategory | null;
  sentiment: SentimentLabel | null;
}

const SYSTEM_PROMPT = `You are a social media spam detection expert. Analyze each comment and classify it.

Return STRICT JSON ONLY matching the response schema.

If spam: set isSpam=true, sentiment=null, spamCategory ∈ {"Phishing Links","Bot Chains","Self-Promotion"}.
Crypto/NFT/trading scams/promos => "Self-Promotion".
If not spam: set isSpam=false, spamCategory=null, sentiment ∈ {"positive","negative","neutral"}.`;

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type OpenAiErrorLike = {
  status?: number;
  message?: string;
};

function isOpenAiErrorLike(err: unknown): err is OpenAiErrorLike {
  return typeof err === 'object' && err !== null;
}

function buildOpenAiErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (isOpenAiErrorLike(err) && typeof err.message === 'string') return err.message;
  return 'OpenAI request failed';
}

function normalizeForPrompt(text: string): string {
  const raw = text.replace(/\s+/g, ' ').trim();
  if (raw.length <= MAX_CHARS_PER_COMMENT) return raw;
  const head = raw.slice(0, Math.max(40, MAX_CHARS_PER_COMMENT - 40));
  const tail = raw.slice(-40);
  return `${head}…${tail}`;
}

const responseSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          index: { type: 'number', description: 'Zero-based index of the comment in the input array' },
          isSpam: { type: 'boolean', description: 'True if the comment is spam' },
          spamCategory: {
            type: ['string', 'null'],
            description: 'Category of spam. Null if not spam.',
            enum: ['Phishing Links', 'Bot Chains', 'Self-Promotion', null],
          },
          sentiment: {
            type: ['string', 'null'],
            description: 'Sentiment of the comment. Only set for non-spam (genuine) comments. Null if spam.',
            enum: ['positive', 'negative', 'neutral', null],
          },
        },
        required: ['index', 'isSpam', 'spamCategory', 'sentiment'],
      },
    },
  },
  required: ['items'],
} as const;

async function classifyBatch(
  comments: { index: number; text: string; username: string }[],
): Promise<OpenAiCommentClassification[]> {
  const prompt = JSON.stringify(comments.map((c) => ({ i: c.index, t: normalizeForPrompt(c.text) })));

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const completion = await getOpenAI().chat.completions.create({
        model: MODEL,
        temperature: 0.1,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: prompt },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'comment_classifications',
            strict: true,
            schema: responseSchema,
          },
        },
      });

      const content = completion.choices[0]?.message?.content ?? '';
      const parsed: { items: Array<{ index: number; isSpam: boolean; spamCategory: SpamCategory | null; sentiment: SentimentLabel | null }> } =
        JSON.parse(content);

      const items = Array.isArray(parsed?.items) ? parsed.items : [];

      const classifications: OpenAiCommentClassification[] = comments.map((c) => {
        const match = items.find((p) => p.index === c.index);
        if (!match) return { isSpam: false, spamCategory: null, sentiment: 'neutral' };
        return {
          isSpam: match.isSpam,
          spamCategory: match.isSpam ? match.spamCategory : null,
          sentiment: match.isSpam ? null : (match.sentiment ?? 'neutral'),
        };
      });

      return classifications;
    } catch (err) {
      console.error(`OpenAI batch attempt ${attempt}/${MAX_RETRIES} failed:`, err);
      const msg = buildOpenAiErrorMessage(err);

      if (attempt < MAX_RETRIES) {
        const backoff = DEFAULT_RETRY_BASE_MS * Math.pow(2, attempt - 1);
        const jitter = Math.floor(Math.random() * 250);
        await sleep(backoff + jitter);
      } else {
        throw new Error(`OpenAI classification failed: ${msg}`);
      }
    }
  }

  throw new Error('OpenAI classification failed after all retries');
}

export async function classifyCommentsWithOpenAI(
  comments: RawComment[],
  onBatch?: (batchIndex: number, totalBatches: number) => void,
): Promise<OpenAiCommentClassification[]> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY is not configured');
  }

  const allClassifications: OpenAiCommentClassification[] = new Array(comments.length);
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

