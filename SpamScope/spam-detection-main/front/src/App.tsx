import { useState, useCallback } from 'react';
import { UrlForm } from './components/UrlForm';
import { Dashboard } from './components/Dashboard';
import { ProfilePage } from './components/ProfilePage';
import { AuthPage } from './components/AuthPage';
import { ThemeToggle } from './components/ThemeToggle';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { analyzeUrlStream, type AnalyzeResponse } from './lib/api';
import { DEFAULT_MAX_COMMENTS } from './lib/commentLimits';
import type { AnalysisStreamProgress, AnalysisMode } from './types';
import { ChainedAnalysisLoader } from './components/ChainedAnalysisLoader';
import { Button } from './components/ui/button';
import type { AnalysisResult } from './types';

type AppState = 'idle' | 'loading' | 'result';
type View = 'home' | 'profile' | 'auth';

function AppContent() {
  const { user, loading: authLoading, logout } = useAuth();
  const [state, setState] = useState<AppState>('idle');
  const [view, setView] = useState<View>('home');
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [cached, setCached] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUrl, setLastUrl] = useState('');
  const [lastMaxComments, setLastMaxComments] = useState(DEFAULT_MAX_COMMENTS);
  const [lastAnalysisMode, setLastAnalysisMode] = useState<AnalysisMode>('both');
  const [loadProgress, setLoadProgress] = useState<AnalysisStreamProgress | null>(null);

  const handleAnalyze = useCallback(
    async (url: string, forceRefresh: boolean, maxComments: number, analysisMode: AnalysisMode) => {
    setError(null);
    setState('loading');
    setLoadProgress(null);
    setLastUrl(url);
    setLastMaxComments(maxComments);
    setLastAnalysisMode(analysisMode);
    try {
      const data: AnalyzeResponse = await analyzeUrlStream(
        url,
        forceRefresh,
        setLoadProgress,
        maxComments,
        analysisMode,
      );
      setResult(data);
      setCached(data.cached ?? false);
      setLastAnalysisMode(data.analysisMode ?? analysisMode);
      setState('result');
    } catch (err: unknown) {
      setState('idle');
      const fromResponse =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : null;
      const message =
        err instanceof Error && err.message
          ? err.message
          : fromResponse ?? 'Something went wrong. Please try again.';
      setError(message);
    } finally {
      setLoadProgress(null);
    }
  }, []);

  const handleReanalyze = useCallback(() => {
    if (lastUrl) void handleAnalyze(lastUrl, true, lastMaxComments, lastAnalysisMode);
  }, [lastUrl, lastMaxComments, lastAnalysisMode, handleAnalyze]);

  const handleSubmitFromForm = useCallback(
    (url: string, maxComments: number, analysisMode: AnalysisMode) => {
      void handleAnalyze(url, false, maxComments, analysisMode);
    },
    [handleAnalyze],
  );

  const handleReset = useCallback(() => {
    setResult(null);
    setState('idle');
    setError(null);
  }, []);

  const handleLogout = useCallback(async () => {
    await logout();
    setView('home');
  }, [logout]);

  function renderHeader() {
    return (
      <header className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-4 px-6 py-3 border-b border-border-primary bg-bg-primary/80 backdrop-blur-lg">
        <button
          onClick={() => { handleReset(); setView('home'); }}
          className="flex items-center gap-2 hover:opacity-80 transition-opacity"
        >
          <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-accent">
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
          </div>
          <span className="text-lg font-semibold text-txt-primary">SpamScope</span>
        </button>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <>
              <span className="text-sm text-txt-tertiary truncate max-w-[120px] sm:max-w-[200px] hidden sm:inline" title={user.email}>
                {user.name}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setView('profile')}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1.5">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                Profile
              </Button>
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                Logout
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={() => setView('auth')}>
              Sign In
            </Button>
          )}
        </div>
      </header>
    );
  }

  if (view === 'auth' && !user) {
    return (
      <div className="min-h-screen bg-bg-primary text-txt-primary">
        <AuthPage onSuccess={() => setView('home')} />
      </div>
    );
  }

  if (view === 'profile' && user) {
    return (
      <div className="min-h-screen bg-bg-primary text-txt-primary">
        {renderHeader()}
        <ProfilePage
          onBack={() => setView('home')}
          onOpenResult={(analysisResult) => {
            setResult(analysisResult);
            setCached(false);
            setLastUrl(analysisResult.url);
            setLastMaxComments(analysisResult.maxComments ?? DEFAULT_MAX_COMMENTS);
            setLastAnalysisMode(analysisResult.analysisMode ?? 'both');
            setState('result');
            setView('home');
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg-primary text-txt-primary">
      {state === 'result' && result ? renderHeader() : null}

      {state === 'idle' && (
        <div className="min-h-screen flex flex-col">
          {!authLoading && renderHeader()}
          <div className="flex-1 flex flex-col items-center justify-center px-4 py-12">
            <div className="w-14 h-14 rounded-2xl bg-accent/10 flex items-center justify-center mb-6">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-accent">
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5" />
                <path d="M2 12l10 5 10-5" />
              </svg>
            </div>
            <h2 className="text-4xl sm:text-5xl font-bold text-txt-primary mb-3 text-center">
              SpamScope
            </h2>
            <p className="text-txt-tertiary mb-8 text-center max-w-md leading-relaxed">
              Paste a post URL. Get a full breakdown of spam activity and genuine audience sentiment.
              {user && <span className="block mt-2 text-sm text-txt-muted">Signed in as {user.name} — your analyses are saved.</span>}
            </p>
            <UrlForm onSubmit={handleSubmitFromForm} loading={false} error={error} />
          </div>
        </div>
      )}

      {state === 'loading' && (
        <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
          <div className="flex flex-col items-center gap-10 w-full">
            <div className="w-16 h-16 rounded-2xl bg-accent/10 flex items-center justify-center shrink-0">
              <svg
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-accent animate-pulse"
                aria-hidden
              >
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5" />
                <path d="M2 12l10 5 10-5" />
              </svg>
            </div>
            <ChainedAnalysisLoader progress={loadProgress} analysisMode={lastAnalysisMode} />
          </div>
        </div>
      )}

      {state === 'result' && result && (
        <div className="px-4 sm:px-6 py-8">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 text-sm text-txt-tertiary hover:text-accent transition-colors"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 12H5" />
                  <path d="M12 19l-7-7 7-7" />
                </svg>
                Analyze another URL
              </button>
            </div>
            <Dashboard result={result} cached={cached} onReanalyze={handleReanalyze} />
          </div>
        </div>
      )}
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
