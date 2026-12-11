import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { PublicProfile, UserPrivate } from '@/src/types/models';

export interface SendOtpResponse {
  sent?: boolean;
  verified?: boolean;
  delivery?: 'email';
  email?: string;
  expiresInMinutes?: number;
  error?: string;
  waitSeconds?: number;
}

interface AuthMeResponse {
  authenticated?: boolean;
  verified?: boolean;
  pendingVerification?: boolean;
  pendingEmail?: string;
  profile?: PublicProfile | null;
  userPrivate?: UserPrivate | null;
  banned?: boolean;
  banReason?: string | null;
}

interface AuthContextValue {
  profile: PublicProfile | null;
  userPrivate: UserPrivate | null;
  authReady: boolean;
  isAuthenticated: boolean;
  pendingVerification: boolean;
  pendingEmail: string;
  isAdmin: boolean;
  isBanned: boolean;
  banReason: string | null;
  authModalOpen: boolean;
  authError: string | null;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  clearAuthError: () => void;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (displayName: string, email: string, password: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  confirmPasswordReset: (email: string, code: string, newPassword: string) => Promise<void>;
  sendOtpCode: () => Promise<SendOtpResponse>;
  verifyOtpCode: (code: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function authFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'X-PressPlay-Client': '1',
    ...(options?.headers as Record<string, string> | undefined),
  };
  if (options?.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const resp = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
  });
  const data = (await resp.json().catch(() => ({}))) as T & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || `Request failed (${resp.status})`);
  }
  return data;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [userPrivate, setUserPrivate] = useState<UserPrivate | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [pendingVerification, setPendingVerification] = useState(false);
  const [pendingEmail, setPendingEmail] = useState('');
  const [isBanned, setIsBanned] = useState(false);
  const [banReason, setBanReason] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadAuthState = useCallback(async () => {
    try {
      const data = await authFetch<AuthMeResponse>('/api/auth/me');
      if (data.authenticated && data.verified && data.profile) {
        setIsAuthenticated(true);
        setPendingVerification(false);
        setPendingEmail(data.pendingEmail || data.userPrivate?.email || '');
        setProfile(data.profile);
        setUserPrivate(data.userPrivate || null);
        setIsBanned(Boolean(data.banned));
        setBanReason(data.banReason || null);
      } else if (data.pendingVerification) {
        setIsAuthenticated(false);
        setPendingVerification(true);
        setPendingEmail(data.pendingEmail || '');
        setProfile(null);
        setUserPrivate(null);
        setIsBanned(false);
        setBanReason(null);
      } else {
        setIsAuthenticated(false);
        setPendingVerification(false);
        setPendingEmail('');
        setProfile(null);
        setUserPrivate(null);
        setIsBanned(false);
        setBanReason(null);
      }
    } catch {
      setIsAuthenticated(false);
      setPendingVerification(false);
      setPendingEmail('');
      setProfile(null);
      setUserPrivate(null);
      setIsBanned(false);
      setBanReason(null);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    loadAuthState();
  }, [loadAuthState]);

  const openAuthModal = useCallback(() => {
    setAuthError(null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthError(null);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      setAuthError(null);
      try {
        await authFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthModalOpen(false);
        await loadAuthState();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sign-in failed.';
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [loadAuthState]
  );

  const registerWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      setAuthError(null);
      try {
        await authFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ displayName, email, password }),
        });
        setAuthModalOpen(false);
        await loadAuthState();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Registration failed.';
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    [loadAuthState]
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    setAuthError(null);
    try {
      await authFetch('/api/auth/password/forgot', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send reset code.';
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const confirmPasswordReset = useCallback(
    async (email: string, code: string, newPassword: string) => {
      setAuthError(null);
      try {
        await authFetch('/api/auth/password/reset', {
          method: 'POST',
          body: JSON.stringify({ email, code, newPassword }),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not reset password.';
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    []
  );

  const sendOtpCode = useCallback(async (): Promise<SendOtpResponse> => {
    const data = await authFetch<SendOtpResponse>('/api/auth/otp/send', {
      method: 'POST',
    });
    if (data.email) setPendingEmail(data.email);
    if (data.verified) {
      await loadAuthState();
    }
    return data;
  }, [loadAuthState]);

  const verifyOtpCode = useCallback(
    async (code: string) => {
      await authFetch('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      await loadAuthState();
    },
    [loadAuthState]
  );

  const logout = useCallback(async () => {
    try {
      await authFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless
    }
    setIsAuthenticated(false);
    setPendingVerification(false);
    setPendingEmail('');
    setProfile(null);
    setUserPrivate(null);
    setIsBanned(false);
    setBanReason(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadAuthState();
  }, [loadAuthState]);

  const isAdmin = Boolean(
    isAuthenticated && (userPrivate?.role === 'admin' || profile?.role === 'admin')
  );

  return (
    <AuthContext.Provider
      value={{
        profile,
        userPrivate,
        authReady,
        isAuthenticated,
        pendingVerification,
        pendingEmail,
        isAdmin,
        isBanned,
        banReason,
        authModalOpen,
        authError,
        openAuthModal,
        closeAuthModal,
        clearAuthError,
        loginWithEmail,
        registerWithEmail,
        requestPasswordReset,
        confirmPasswordReset,
        sendOtpCode,
        verifyOtpCode,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
