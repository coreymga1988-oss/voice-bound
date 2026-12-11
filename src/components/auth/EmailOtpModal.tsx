import { useState, useEffect, useRef } from 'react';
import { Mail, ShieldCheck, Loader2, RefreshCw, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/src/lib/AuthContext';
import Logo from '@/src/components/Logo';

export default function EmailOtpModal() {
  const {
    pendingVerification,
    pendingEmail,
    sendOtpCode,
    verifyOtpCode,
    logout,
  } = useAuth();

  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const autoSentForEmail = useRef<string | null>(null);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (!pendingVerification) {
      autoSentForEmail.current = null;
      setDigits(['', '', '', '', '', '']);
      setErrorMsg('');
      return;
    }
    if (pendingEmail && autoSentForEmail.current !== pendingEmail) {
      autoSentForEmail.current = pendingEmail;
      setSending(true);
      sendOtpCode()
        .then((res) => {
          if (res.sent) {
            setCooldown(30);
          }
        })
        .catch((err) => {
          setErrorMsg(err instanceof Error ? err.message : 'Could not send verification email');
        })
        .finally(() => setSending(false));
    }
  }, [pendingVerification, pendingEmail, sendOtpCode]);

  if (!pendingVerification) return null;

  const code = digits.join('');

  const handleDigitChange = (index: number, rawVal: string) => {
    const cleaned = rawVal.replace(/\D/g, '');
    setErrorMsg('');
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < 6 && index + i < 6; i++) {
        next[index + i] = cleaned[i] || '';
      }
      setDigits(next);
      const focusIdx = Math.min(5, index + cleaned.length);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'Enter' && code.length === 6) {
      handleVerify();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setDigits(next);
    setErrorMsg('');
    inputRefs.current[Math.min(5, pasted.length)]?.focus();
  };

  const handleVerify = async () => {
    if (code.length !== 6) {
      setErrorMsg('Enter all 6 digits from your verification email.');
      return;
    }
    setVerifying(true);
    setErrorMsg('');
    try {
      await verifyOtpCode(code);
      toast.success('Email verified! Your login is saved until you log out.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid verification code');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || sending) return;
    setSending(true);
    setErrorMsg('');
    try {
      const res = await sendOtpCode();
      if (res.sent) {
        setCooldown(30);
        toast.success('A new 6-digit code was sent.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not resend code');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-background/95 backdrop-blur-xl flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-6">
        <div className="flex justify-center">
          <Logo height={38} to="/" subtitle="VOICE STUDIO" />
        </div>

        <div className="neon-card p-7 space-y-5">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-xl bg-primary/15 text-primary flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <span className="eyebrow justify-center">Login Verification</span>
            <h1 className="font-display text-3xl tracking-wide">Enter 6-Digit Email Code</h1>
            <p className="text-xs text-muted-foreground leading-relaxed">
              We sent a 6-digit verification code to{' '}
              <span className="text-foreground font-medium">{pendingEmail}</span>. Once verified, your login stays saved until you sign out.
            </p>
          </div>

          {/* 6-Digit Input Boxes */}
          <div className="flex justify-center gap-2 sm:gap-2.5">
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                maxLength={6}
                value={digit}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                aria-label={`Verification code digit ${idx + 1}`}
                className="w-11 h-13 sm:w-12 sm:h-14 text-center font-mono text-xl font-bold rounded-xl bg-secondary border border-border text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors tabular-nums"
              />
            ))}
          </div>

          {errorMsg && (
            <p className="text-xs text-destructive text-center bg-destructive/10 border border-destructive/30 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          <button
            type="button"
            onClick={handleVerify}
            disabled={verifying || code.length !== 6}
            className="w-full py-3 px-4 rounded-xl bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-widest hover:opacity-90 disabled:opacity-40 transition-opacity flex items-center justify-center gap-2"
          >
            {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
            {verifying ? 'Verifying...' : 'Verify & Continue'}
          </button>

          <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
            <button
              type="button"
              onClick={handleResend}
              disabled={sending || cooldown > 0}
              className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-primary disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${sending ? 'animate-spin' : ''}`} />
              {cooldown > 0 ? `Resend in ${cooldown}s` : sending ? 'Sending...' : 'Resend Code'}
            </button>

            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-destructive"
            >
              <LogOut className="w-3.5 h-3.5" /> Switch Account
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
