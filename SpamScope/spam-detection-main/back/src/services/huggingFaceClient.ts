import { HfInference } from '@huggingface/inference';
import type { RawComment, SentimentLabel, SpamCategory } from '../types/index.js';

export interface CommentClassification {
  isSpam: boolean;
  spamCategory: SpamCategory | null;
  sentiment: SentimentLabel | null;
}

/** Fired immediately before each Hugging Face inference call (per comment). */
export interface HfModelRunProgress {
  phase: 'spam' | 'sentiment' | 'spam_category';
  commentIndex: number;
  totalComments: number;
}

const SPAM_CATEGORY_LABELS: Record<SpamCategory, string> = {
  'Phishing Links': 'phishing or malicious link',
  'Bot Chains': 'bot chain or coordinated spam',
  'Self-Promotion': 'self promotion or scam offer',
};

const SPAM_MODEL =
  process.env.HF_SPAM_MODEL ?? 'nahiar/spam-detection-xlm-roberta-v2';
const SENTIMENT_MODEL =
  process.env.HF_SENTIMENT_MODEL ?? 'cardiffnlp/twitter-xlm-roberta-base-sentiment';
const SPAM_CATEGORY_MODEL =
  process.env.HF_SPAM_CATEGORY_MODEL ?? 'MoritzLaurer/mDeBERTa-v3-base-mnli-xnli';

const HF_TIMEOUT_MS = 20_000;
const MIN_SPAM_THRESHOLD = Number(process.env.HF_SPAM_THRESHOLD ?? 0.65);
const MAX_CHARS_PER_COMMENT = Number(process.env.HF_MAX_COMMENT_CHARS ?? 512);
const USE_SPAM_CATEGORY_MODEL =
  (process.env.HF_USE_SPAM_CATEGORY_MODEL ?? '').trim().toLowerCase() === 'true' ||
  (process.env.HF_USE_SPAM_CATEGORY_MODEL ?? '').trim() === '1';

type LabelScore = { label: string; score: number };

/** Inference providers sometimes return a single object or { labels, scores } instead of an array. */
function normalizeZeroShotOutput(output: unknown): LabelScore[] {
  if (Array.isArray(output)) {
    return output.map((x) => ({
      label: String((x as LabelScore).label ?? ''),
      score: Number((x as LabelScore).score ?? 0),
    }));
  }
  if (output && typeof output === 'object') {
    const o = output as Record<string, unknown>;
    if (Array.isArray(o.labels) && Array.isArray(o.scores)) {
      const scores = o.scores as unknown[];
      return o.labels.map((label, i) => ({
        label: String(label),
        score: Number(scores[i] ?? 0),
      }));
    }
  }
  return [];
}

function normalizeTextClassificationOutput(output: unknown): LabelScore[] {
  if (!output) return [];
  if (Array.isArray(output)) {
    const flat = output.flat(2) as LabelScore[];
    return flat.map((x) => ({
      label: String(x?.label ?? ''),
      score: Number(x?.score ?? 0),
    }));
  }
  if (typeof output === 'object' && 'label' in (output as object)) {
    const x = output as LabelScore;
    return [{ label: String(x.label ?? ''), score: Number(x.score ?? 0) }];
  }
  return [];
}

function normalizeForInference(text: string): string {
  const raw = (text ?? '').replace(/\s+/g, ' ').trim();
  if (raw.length <= MAX_CHARS_PER_COMMENT) return raw;
  const head = raw.slice(0, Math.max(80, MAX_CHARS_PER_COMMENT - 80));
  const tail = raw.slice(-80);
  return `${head}…${tail}`;
}

function isLikelyBotChainTemplate(text: string): boolean {
  const raw = text.trim();
  if (raw.length < 6) return false;
  const lower = raw.toLowerCase();

  if ((raw.match(/@/g) ?? []).length >= 4) return true;

  const segments = lower
    .split(/[.!?;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);
  if (segments.length >= 2 && segments[0] === segments[1]) return true;

  if (
    raw.length <= 140 &&
    /^(nice|cool|awesome|amazing|great (video|content|job)|love (this|it|your)|subscribed|subbed|first|early|who'?s watching|check out my|follow (me|for)|link in bio|subscribe (to )?my|goat|fire|legend|underrated)\b/i.test(
      lower,
    )
  ) {
    return true;
  }

  if (/\b(subsribe|subscriebe|subcribe|subscibe)\b/i.test(lower)) return true;
  if (lower.length <= 40 && /^(.)\1{7,}$/.test(lower.replace(/\s/g, ''))) return true;

  return false;
}

function heuristicSpamCategory(text: string): SpamCategory {
  const lower = text.toLowerCase();
  const hasLink = /https?:\/\/|www\.|bit\.ly|t\.co|tinyurl\.com/i.test(lower);
  const botTemplate = isLikelyBotChainTemplate(text);
  const hasPromo =
    /follow me|check my|subscribe|link in bio|dm me|dm for|check out my|подпиш|переходи|ссылка в профиле|пиши в лс|чекни/i.test(
      lower,
    );
  const hasCrypto =
    /crypto|nft|bitcoin|ethereum|trading|invest|passive income|earn.*\d+x|giveaway|крипт|биткоин|эфириум|инвест|трейдинг|заработ/i.test(
      lower,
    );

  if (hasLink) return 'Phishing Links';
  if (botTemplate) return 'Bot Chains';
  if (hasPromo || hasCrypto) return 'Self-Promotion';
  return 'Self-Promotion';
}

function getClient(): HfInference {
  const token = process.env.HF_API_KEY ?? process.env.HUGGINGFACE_API_KEY ?? '';
  if (!token) {
    throw new Error('HF_API_KEY (or HUGGINGFACE_API_KEY) is not configured');
  }
  return new HfInference(token);
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return await Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error(`Hugging Face request timeout after ${timeoutMs}ms`)), timeoutMs);
    }),
  ]);
}

function mapSentimentLabel(rawLabel: string): SentimentLabel {
  const normalized = rawLabel.toLowerCase().trim();
  if (normalized.includes('neg')) return 'negative';
  if (normalized.includes('neu')) return 'neutral';
  if (normalized.includes('pos')) return 'positive';
  if (normalized === 'label_0') return 'negative';
  if (normalized === 'label_1') return 'neutral';
  if (normalized === 'label_2') return 'positive';
  return 'neutral';
}

async function classifySpam(hf: HfInference, text: string): Promise<{ isSpam: boolean; score: number }> {
  const input = normalizeForInference(text);

  // Prefer real text-classification spam models (e.g. HAM/SPAM) for quality.
  try {
    const raw = await withTimeout(
      hf.textClassification({
        model: SPAM_MODEL,
        inputs: input,
        parameters: { top_k: 5 },
      }),
      HF_TIMEOUT_MS,
    );

    const output = normalizeTextClassificationOutput(raw);
    if (output.length) {
      const lower = output.map((x) => ({ label: x.label.toLowerCase().trim(), score: x.score }));
      const spam = lower.find((x) => x.label === 'spam' || x.label.endsWith('_spam') || x.label.includes('spam'));
      const ham = lower.find((x) => x.label === 'ham' || x.label.includes('not_spam') || x.label.includes('not spam'));
      const spamScore = spam?.score ?? (ham ? 1 - ham.score : 0);
      const isSpam = spamScore >= MIN_SPAM_THRESHOLD;
      return { isSpam, score: spamScore };
    }
  } catch {
    // Fall back to zero-shot below.
  }

  // Zero-shot fallback for generic NLI models. Add RU synonyms to reduce failures on Russian-only comments.
  const raw = await withTimeout(
    hf.zeroShotClassification({
      model: SPAM_MODEL,
      inputs: input,
      parameters: {
        candidate_labels: ['spam', 'not spam', 'спам', 'не спам'],
        multi_label: false,
      },
    }),
    HF_TIMEOUT_MS,
  );

  const output = normalizeZeroShotOutput(raw).map((x) => ({
    label: x.label.toLowerCase().trim(),
    score: x.score,
  }));
  const spamScore = Math.max(
    output.find((x) => x.label === 'spam')?.score ?? 0,
    output.find((x) => x.label === 'спам')?.score ?? 0,
  );
  const notSpamScore = Math.max(
    output.find((x) => x.label === 'not spam')?.score ?? 0,
    output.find((x) => x.label === 'не спам')?.score ?? 0,
  );
  const isSpam = spamScore >= MIN_SPAM_THRESHOLD && spamScore >= notSpamScore;
  return { isSpam, score: spamScore };
}

async function classifySentiment(hf: HfInference, text: string): Promise<SentimentLabel> {
  const raw = await withTimeout(
    hf.textClassification({
      model: SENTIMENT_MODEL,
      inputs: normalizeForInference(text),
      parameters: { top_k: 3 },
    }),
    HF_TIMEOUT_MS
  );

  const output = normalizeTextClassificationOutput(raw);
  if (!output.length) return 'neutral';
  const best = [...output].sort((a, b) => b.score - a.score)[0];
  return mapSentimentLabel(best.label);
}

async function classifySpamCategory(hf: HfInference, text: string): Promise<SpamCategory> {
  const input = normalizeForInference(text);

  if (!USE_SPAM_CATEGORY_MODEL) {
    return heuristicSpamCategory(input);
  }

  const candidateLabels = Object.values(SPAM_CATEGORY_LABELS);
  const raw = await withTimeout(
    hf.zeroShotClassification({
      model: SPAM_CATEGORY_MODEL,
      inputs: input,
      parameters: {
        candidate_labels: candidateLabels,
        multi_label: false,
      },
    }),
    HF_TIMEOUT_MS
  );

  const output = normalizeZeroShotOutput(raw);
  if (!output.length) return 'Bot Chains';
  const best = [...output].sort((a, b) => b.score - a.score)[0];
  const pair = Object.entries(SPAM_CATEGORY_LABELS).find(([, label]) => label === best.label);
  return (pair?.[0] as SpamCategory | undefined) ?? 'Bot Chains';
}

export async function classifyComments(
  comments: RawComment[],
  onProgress?: (e: HfModelRunProgress) => void
): Promise<CommentClassification[]> {
  const hf = getClient();
  const out: CommentClassification[] = [];
  const totalComments = comments.length;

  for (let i = 0; i < comments.length; i++) {
    const comment = comments[i];
    const text = comment.text?.trim() ?? '';
    if (!text) {
      out.push({ isSpam: false, spamCategory: null, sentiment: 'neutral' });
      continue;
    }

    onProgress?.({ phase: 'spam', commentIndex: i, totalComments });
    const spam = await classifySpam(hf, text);
    if (!spam.isSpam) {
      onProgress?.({ phase: 'sentiment', commentIndex: i, totalComments });
      const sentiment = await classifySentiment(hf, text);
      out.push({ isSpam: false, spamCategory: null, sentiment });
      continue;
    }

    onProgress?.({ phase: 'spam_category', commentIndex: i, totalComments });
    const spamCategory = await classifySpamCategory(hf, text);
    out.push({ isSpam: true, spamCategory, sentiment: null });
  }

  return out;
}

/**
 * Lightweight spam-only scorer for the browser extension flow — returns the raw
 * probability per comment (NaN if the HF call failed for that item) so callers
 * can band scores into spam / maybe-spam / clean without paying for sentiment
 * or category inference.
 */
export async function getSpamScores(texts: string[]): Promise<number[]> {
  const hf = getClient();
  const out: number[] = [];
  for (const text of texts) {
    const t = (text ?? '').trim();
    if (!t) {
      out.push(0);
      continue;
    }
    try {
      const { score } = await classifySpam(hf, t);
      out.push(score);
    } catch {
      out.push(Number.NaN);
    }
  }
  return out;
}
