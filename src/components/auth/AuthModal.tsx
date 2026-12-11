import { useState, useEffect } from 'react';
import { X, Mail, Lock, User, Loader2, ArrowRight, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/src/lib/AuthContext';
import Logo from '@/src/components/Logo';

type AuthMode = 'signin' | 'signup' | 'reset';

export default function AuthModal() {
  const {
    authModalOpen,
    authError,
    closeAuthModal,
    clearAuthError,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    resetPassword,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!authModalOpen) {
      setLocalError('');
      setPassword('');
      setSubmitting(false);
      setGoogleLoading(false);
    }
  }, [authModalOpen]);

  if (!authModalOpen) return null;

  const activeError = localError || authError || '';

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError('');
    clearAuthError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    clearAuthError();

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setLocalError('Enter your email address.');
      return;
    }

    if (mode === 'reset') {
      setSubmitting(true);
      try {
        await resetPassword(cleanEmail);
        toast.success('Password reset link sent to your email.');
        switchMode('signin');
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Could not send reset email.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        if (!displayName.trim()) {
          setLocalError('Enter a display name for your creator profile.');
          setSubmitting(false);
          return;
        }
        await registerWithEmail(displayName, cleanEmail, password);
      } else {
        await loginWithEmail(cleanEmail, password);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setLocalError('');
    clearAuthError();
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] bg-background/90 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
      <div className="max-w-md w-full neon-card p-6 sm:p-7 space-y-5 relative my-auto">
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center space-y-2 pt-1">
          <div className="flex justify-center mb-2">
            <Logo height={34} to="/" subtitle="VOICE STUDIO" />
          </div>
          <span className="eyebrow justify-center">
            {mode === 'signup'
              ? 'Join Press Play'
              : mode === 'reset'
                ? 'Account Recovery'
                : 'Member Access'}
          </span>
          <h2 className="font-display text-3xl tracking-wide">
            {mode === 'signup'
              ? 'Create Your Account'
              : mode === 'reset'
                ? 'Reset Your Password'
                : 'Sign In To Studio'}
          </h2>
        </div>

        {mode !== 'reset' && (
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-secondary border border-border">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`py-2 rounded-lg font-tech text-[11px] uppercase tracking-wider transition-colors ${
                mode === 'signin'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`py-2 rounded-lg font-tech text-[11px] uppercase tracking-wider transition-colors ${
                mode === 'signup'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {activeError && (
          <div className="flex items-start gap-2.5 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-xl px-3.5 py-2.5 leading-relaxed">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{activeError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Display Name</label>
              <div className="relative">
                <User className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your studio name"
                  maxLength={80}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm focus:outline-none focus:border-primary"
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-xs text-muted-foreground block mb-1">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-muted-foreground">Password</label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-[11px] text-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm focus:outline-none focus:border-primary"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || googleLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-widest hover:opacity-90 disabled:opacity-40 transition-opacity flex items-center justify-center gap-2"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
            {mode === 'signup'
              ? submitting
                ? 'Creating Account...'
                : 'Create Account'
              : mode === 'reset'
                ? submitting
                  ? 'Sending Link...'
                  : 'Send Reset Link'
                : submitting
                  ? 'Signing In...'
                  : 'Sign In'}
          </button>
        </form>

        {mode === 'reset' ? (
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className="w-full text-center text-xs text-muted-foreground hover:text-primary"
          >
            ← Back to Sign In
          </button>
        ) : (
          <>
            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-border" />
              <span className="shrink mx-3 font-tech text-[10px] uppercase tracking-widest text-muted-foreground">
                or
              </span>
              <div className="flex-grow border-t border-border" />
            </div>

            <button
              type="button"
              onClick={handleGoogle}
              disabled={googleLoading || submitting}
              className="w-full py-2.5 px-4 rounded-xl border border-border bg-secondary/70 hover:border-primary/50 hover:bg-secondary text-foreground text-xs font-medium transition-colors flex items-center justify-center gap-2.5 disabled:opacity-40"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5.04c1.9 0 3.59.65 4.92 1.93l3.68-3.68C18.37 1.19 15.42 0 12 0 7.31 0 3.26 2.69 1.29 6.61l4.29 3.33C6.59 6.99 9.07 5.04 12 5.04z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.51h6.47c-.28 1.49-1.12 2.75-2.38 3.6l3.85 2.99c2.25-2.08 3.55-5.14 3.55-8.83z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.58 14.06c-.24-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29L1.29 6.15A11.97 11.97 0 0 0 0 11.77c0 1.93.46 3.75 1.29 5.36l4.29-3.07z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23.54c3.24 0 5.96-1.07 7.94-2.9l-3.85-2.99c-1.07.72-2.44 1.15-4.09 1.15-2.93 0-5.41-1.95-6.42-4.61l-4.29 3.07C3.26 20.85 7.31 23.54 12 23.54z"
                  />
                </svg>
              )}
              <span>Continue with Google</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
