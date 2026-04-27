import type {
  Platform,
  RawComment,
  AnalysisStreamProgress,
  CommentAnalysisPayload,
  SpamCategory,
} from '../types/index.js';
import {
  classifyComments,
  type CommentClassification,
  type HfModelRunProgress,
} from './huggingFaceClient.js';
import { buildCommentAnalysisPayload, normalizeSpamCategory } from '../analysis/analysisPayload.js';

function mapHfProgress(e: HfModelRunProgress): AnalysisStreamProgress {
  const { commentIndex, totalComments } = e;
  switch (e.phase) {
    case 'spam':
      return { step: 'spam_model', commentIndex, totalComments };
    case 'sentiment':
      return { step: 'sentiment_model', commentIndex, totalComments };
    case 'spam_category':
      return { step: 'spam_category_model', commentIndex, totalComments };
  }
}

/** Bot-chain style spam from templates / repetition / mass mentions — not emoji-only heuristics. */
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
    raw.length <= 120 &&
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

function heuristicFallback(comment: RawComment): CommentClassification {
  const text = comment.text.toLowerCase();
  const hasLink = /https?:\/\/|bit\.ly|t\.co/i.test(text);
  const hasCrypto =
    /crypto|nft|bitcoin|ethereum|trading|invest|passive income|earn.*\d+x|giveaway|крипт|биткоин|эфириум|инвест|трейдинг|заработ/i.test(
      text,
    );
  const hasPromo =
    /follow me|check my|subscribe|link in bio|dm me|dm for|check out my|подпиш|переходи|ссылка в профиле|пиши в лс|чекни/i.test(
      text,
    );
  const botTemplate = isLikelyBotChainTemplate(comment.text);
  const isSpam = hasCrypto || (hasLink && (hasCrypto || hasPromo || botTemplate)) || hasPromo || botTemplate;

  if (!isSpam) {
    const sentiment =
      /love|great|thanks|thank you|awesome|amazing|helpful|excellent|enjoy|best|good|nice|well done|clean|quality|respect|спасибо|класс|отлично|супер|лучший|нравится|круто/i.test(
        text,
      )
        ? ('positive' as const)
        : /hate|bad|worst|terrible|awful|boring|waste|dislike|disappointed|annoying|ужас|плохо|отстой|ненавижу|бесит|разочарован/i.test(
            text,
          )
          ? ('negative' as const)
          : ('neutral' as const);
    return { isSpam: false, spamCategory: null, sentiment };
  }

  let category: SpamCategory = 'Bot Chains';
  if (botTemplate) category = 'Bot Chains';
  else if (hasLink) category = 'Phishing Links';
  else if (hasPromo || hasCrypto) category = 'Self-Promotion';

  return { isSpam: true, spamCategory: category, sentiment: null };
}

export async function runMlAnalysis(
  comments: RawComment[],
  _platform: Platform,
  options?: { onModelProgress?: (p: AnalysisStreamProgress) => void },
): Promise<{ payload: CommentAnalysisPayload; usedFallback: boolean }> {
  let classifications: CommentClassification[];
  let usedFallback = false;

  const onHfProgress = options?.onModelProgress
    ? (e: HfModelRunProgress) => options.onModelProgress!(mapHfProgress(e))
    : undefined;

  try {
    classifications = await classifyComments(comments, onHfProgress);
  } catch (err) {
    console.warn('ML classification failed, using heuristic fallback:', err);
    classifications = comments.map(heuristicFallback);
    usedFallback = true;
  }

  const normalized: CommentClassification[] = classifications.map((c) => ({
    isSpam: c.isSpam,
    spamCategory: c.isSpam ? normalizeSpamCategory(c.spamCategory ?? undefined) : null,
    sentiment: c.isSpam ? null : c.sentiment,
  }));

  const payload = buildCommentAnalysisPayload(comments, normalized);

  if (usedFallback) {
    console.warn('Analysis completed with heuristic fallback (ML provider unavailable)');
  }

  return { payload, usedFallback };
}
