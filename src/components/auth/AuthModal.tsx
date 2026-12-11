import { useState, useEffect } from 'react';
import { X, Mail, Lock, User, Loader2, ArrowRight, AlertCircle, ShieldCheck } from 'lucide-react';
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
    loginWithEmail,
    registerWithEmail,
    requestPasswordReset,
    confirmPasswordReset,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetStep, setResetStep] = useState<'email' | 'code'>('email');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!authModalOpen) {
      setLocalError('');
      setPassword('');
      setResetCode('');
      setNewPassword('');
      setResetStep('email');
      setSubmitting(false);
    }
  }, [authModalOpen]);

  if (!authModalOpen) return null;

  const activeError = localError || authError || '';

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError('');
    setResetStep('email');
    setResetCode('');
    setNewPassword('');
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
        if (resetStep === 'email') {
          await requestPasswordReset(cleanEmail);
          toast.success('If an account exists for that email, a 6-digit reset code was sent.');
          setResetStep('code');
        } else {
          if (!/^\d{6}$/.test(resetCode.trim())) {
            setLocalError('Enter the 6-digit code from your email.');
            setSubmitting(false);
            return;
          }
          if (newPassword.length < 6) {
            setLocalError('New password must be at least 6 characters.');
            setSubmitting(false);
            return;
          }
          await confirmPasswordReset(cleanEmail, resetCode.trim(), newPassword);
          toast.success('Password updated! You can now sign in.');
          switchMode('signin');
        }
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Password reset failed.');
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

          {mode === 'reset' && resetStep === 'code' && (
            <>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">6-Digit Reset Code</label>
                <div className="relative">
                  <ShieldCheck className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-secondary border border-border font-mono text-sm tracking-[0.25em] focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">New Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    autoComplete="new-password"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
            </>
          )}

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
            disabled={submitting}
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
                ? resetStep === 'email'
                  ? submitting
                    ? 'Sending Code...'
                    : 'Send 6-Digit Reset Code'
                  : submitting
                    ? 'Resetting...'
                    : 'Set New Password'
                : submitting
                  ? 'Signing In...'
                  : 'Sign In'}
          </button>
        </form>

        {mode === 'reset' && (
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className="w-full text-center text-xs text-muted-foreground hover:text-primary"
          >
            ← Back to Sign In
          </button>
        )}

        <p className="text-[11px] text-center text-muted-foreground pt-1 leading-relaxed">
          All logins are protected by a 6-digit email verification code sent via Brevo.
        </p>
      </div>
    </div>
  );
}
