import type { AnalysisStreamProgress, AnalysisMode } from '../types';

type StepMeta = { step: AnalysisStreamProgress['step']; label: string; detail: string };

function stepsForMode(mode: AnalysisMode): StepMeta[] {
  const fetchStep: StepMeta = {
    step: 'fetch_comments',
    label: 'Fetch comments',
    detail: 'Loading thread from the platform',
  };
  const ml: StepMeta[] = [
    { step: 'spam_model', label: 'Spam classifier', detail: 'DeBERTa · zero-shot spam / not spam' },
    { step: 'sentiment_model', label: 'Sentiment', detail: 'XLM-RoBERTa · genuine comments' },
    { step: 'spam_category_model', label: 'Spam category', detail: 'DeBERTa · spam type' },
  ];
  const ai: StepMeta[] = [
    { step: 'ai_batch', label: 'AI classifier', detail: 'Gemini · structured JSON batches' },
  ];
  if (mode === 'ml') return [fetchStep, ...ml];
  if (mode === 'ai') return [fetchStep, ...ai];
  return [fetchStep, ...ml, ...ai];
}

function chainIndex(p: AnalysisStreamProgress | null, steps: StepMeta[]): number {
  if (!p) return -1;
  if (p.step === 'cache_hit') return -1;
  return steps.findIndex((s) => s.step === p.step);
}

function commentLine(p: AnalysisStreamProgress | null): string | null {
  if (!p) return null;
  if (
    p.step === 'spam_model' ||
    p.step === 'sentiment_model' ||
    p.step === 'spam_category_model'
  ) {
    return `Comment ${p.commentIndex + 1} / ${p.totalComments}`;
  }
  if (p.step === 'ai_batch') {
    return `Batch ${p.batchIndex + 1} / ${p.totalBatches}`;
  }
  return null;
}

export interface ChainedAnalysisLoaderProps {
  progress: AnalysisStreamProgress | null;
  analysisMode: AnalysisMode;
}

export function ChainedAnalysisLoader({ progress, analysisMode }: ChainedAnalysisLoaderProps) {
  const CHAIN_STEPS = stepsForMode(analysisMode);

  if (progress?.step === 'cache_hit') {
    return (
      <div className="flex flex-col items-center gap-4 text-center max-w-md">
        <div className="w-16 h-16 rounded-2xl bg-accent/10 flex items-center justify-center">
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-accent"
            aria-hidden
          >
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
        </div>
        <p className="text-txt-secondary text-sm leading-relaxed">Loaded saved analysis from cache.</p>
      </div>
    );
  }

  const activeIdx = chainIndex(progress, CHAIN_STEPS);
  const sub = commentLine(progress);
  const activeMeta = activeIdx >= 0 ? CHAIN_STEPS[activeIdx] : null;

  return (
    <div className="flex flex-col items-center gap-8 w-full max-w-lg px-2">
      <div className="flex items-center justify-center gap-0 w-full">
        {CHAIN_STEPS.map((s, i) => {
          const isActive = i === activeIdx;
          const isPast = activeIdx > i;
          return (
            <div key={s.step} className="flex items-center flex-1 min-w-0">
              <div className="flex flex-col items-center flex-1 min-w-0">
                <div
                  className={[
                    'w-3 h-3 rounded-full transition-all duration-300 shrink-0',
                    isActive
                      ? 'bg-accent scale-125 ring-4 ring-accent/25 animate-pulse'
                      : isPast
                        ? 'bg-accent/80'
                        : 'bg-bg-tertiary',
                  ].join(' ')}
                  aria-hidden
                />
                <span
                  className={[
                    'mt-2 text-[10px] sm:text-xs font-medium text-center leading-tight px-0.5',
                    isActive ? 'text-accent' : isPast ? 'text-txt-secondary' : 'text-txt-muted',
                  ].join(' ')}
                >
                  {s.label}
                </span>
              </div>
              {i < CHAIN_STEPS.length - 1 ? (
                <div
                  className={[
                    'h-0.5 flex-1 min-w-[8px] mx-0.5 sm:mx-1 -mt-5 transition-colors duration-300',
                    activeIdx > i ? 'bg-accent/50' : 'bg-border-primary',
                  ].join(' ')}
                  aria-hidden
                />
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-2 text-center">
        {activeMeta ? (
          <>
            <p className="text-sm font-medium text-txt-primary">{activeMeta.detail}</p>
            {sub ? <p className="text-xs text-txt-tertiary tabular-nums">{sub}</p> : null}
          </>
        ) : (
          <p className="text-sm text-txt-tertiary">Preparing analysis…</p>
        )}
      </div>
    </div>
  );
}
