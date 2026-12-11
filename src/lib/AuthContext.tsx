import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { clampStr } from './validation';
import type { PublicProfile, UserPrivate, UserRole } from '@/src/types/models';

export interface SendOtpResponse {
  sent?: boolean;
  verified?: boolean;
  delivery?: 'email';
  email?: string;
  expiresInMinutes?: number;
  error?: string;
  waitSeconds?: number;
}

export function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Google Sign-In requires adding "${host}" to Firebase Console → Authentication → Settings → Authorized domains. You can also sign in with Email & Password below.`;
    case 'auth/popup-blocked':
      return 'Browser blocked the Google sign-in popup. Please allow popups or sign in with Email & Password.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before finishing.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not enabled yet in Firebase Console → Authentication → Sign-in method.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many sign-in attempts. Please wait a moment before trying again.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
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
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (displayName: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  sendOtpCode: () => Promise<SendOtpResponse>;
  verifyOtpCode: (code: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [userPrivate, setUserPrivate] = useState<UserPrivate | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [pendingEmailState, setPendingEmailState] = useState('');
  const [isBanned, setIsBanned] = useState(false);
  const [banReason, setBanReason] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncUserDocs = useCallback(async (fbUser: FirebaseUser) => {
    const uid = fbUser.uid;
    const email = fbUser.email || '';
    const isBootstrapAdmin =
      fbUser.emailVerified && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    const pubRef = doc(db, 'public_profiles', uid);
    const privRef = doc(db, 'user_private', uid);
    const banRef = doc(db, 'banned_users', uid);

    let pubSnap;
    let privSnap;
    try {
      [pubSnap, privSnap] = await Promise.all([getDoc(pubRef), getDoc(privRef)]);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `public_profiles/${uid}`);
    }

    try {
      const banSnap = await getDoc(banRef);
      if (banSnap.exists()) {
        setIsBanned(true);
        setBanReason(String(banSnap.data().reason || 'Your studio access has been suspended.'));
      } else {
        setIsBanned(false);
        setBanReason(null);
      }
    } catch {
      setIsBanned(false);
      setBanReason(null);
    }

    const defaultRole: UserRole = isBootstrapAdmin ? 'admin' : 'user';
    const displayName = clampStr(
      fbUser.displayName || email.split('@')[0] || 'Creator',
      80
    );

    if (!pubSnap.exists() || !privSnap.exists()) {
      const batch = writeBatch(db);
      if (!pubSnap.exists()) {
        batch.set(pubRef, {
          uid,
          displayName,
          preferredCreditName: displayName,
          bio: '',
          avatarUrl: clampStr(fbUser.photoURL || '', 500),
          coverImageUrl: '',
          location: '',
          website: '',
          resumeWebsite: '',
          demoReelUrl: '',
          pricingInfo: '',
          lookingFor: '',
          skills: [],
          voiceTags: [],
          equipment: [],
          interests: [],
          portfolioUrls: [],
          isAvailable: true,
          role: defaultRole,
          ageVerified: false,
          submissionsCount: 0,
          projectsCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (!privSnap.exists()) {
        batch.set(privRef, {
          uid,
          email: clampStr(email, 200),
          role: defaultRole,
          ageVerified: false,
          banned: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `public_profiles/${uid}`);
      }
    }

    if (fbUser.emailVerified && email) {
      try {
        const invQ = query(
          collection(db, 'invites'),
          where('email', '==', email),
          limit(5)
        );
        const invSnap = await getDocs(invQ);
        for (const invDoc of invSnap.docs) {
          if (invDoc.data().status === 'pending') {
            await updateDoc(doc(db, 'invites', invDoc.id), { status: 'accepted' });
          }
        }
      } catch {
        // Ignore invite lookup errors
      }
    }

    try {
      const [freshPub, freshPriv] = await Promise.all([getDoc(pubRef), getDoc(privRef)]);
      if (freshPub.exists()) {
        setProfile({ id: freshPub.id, ...(freshPub.data() as Omit<PublicProfile, 'id'>) });
      }
      if (freshPriv.exists()) {
        setUserPrivate({ id: freshPriv.id, ...(freshPriv.data() as Omit<UserPrivate, 'id'>) });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `public_profiles/${uid}`);
    }
  }, []);

  const checkOtpStatus = useCallback(async (fbUser: FirebaseUser): Promise<boolean> => {
    try {
      const token = await fbUser.getIdToken();
      const resp = await fetch('/api/auth/otp/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        setOtpVerified(false);
        setPendingEmailState(fbUser.email || '');
        return false;
      }
      const data = (await resp.json()) as { verified?: boolean; email?: string };
      const isVerified = Boolean(data.verified);
      setPendingEmailState(data.email || fbUser.email || '');
      setOtpVerified(isVerified);
      return isVerified;
    } catch {
      setOtpVerified(false);
      setPendingEmailState(fbUser.email || '');
      return false;
    }
  }, []);

  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      const msg = formatFirebaseAuthError(err);
      setAuthError(msg);
      setAuthModalOpen(true);
    });

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        setAuthModalOpen(false);
        setAuthError(null);
        const verified = await checkOtpStatus(fbUser);
        if (verified) {
          try {
            await syncUserDocs(fbUser);
          } catch (err) {
            console.error('Failed to sync user docs:', err);
          }
        } else {
          setProfile(null);
          setUserPrivate(null);
        }
      } else {
        setOtpVerified(false);
        setPendingEmailState('');
        setProfile(null);
        setUserPrivate(null);
        setIsBanned(false);
        setBanReason(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [checkOtpStatus, syncUserDocs]);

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

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          const msg = formatFirebaseAuthError(redirectErr);
          setAuthError(msg);
          throw new Error(msg);
        }
      }
      const msg = formatFirebaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const registerWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      setAuthError(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanName = clampStr(displayName, 80);
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName });
        }
      } catch (err) {
        const msg = formatFirebaseAuthError(err);
        setAuthError(msg);
        throw new Error(msg);
      }
    },
    []
  );

  const resetPassword = useCallback(async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const sendOtpCode = useCallback(async (): Promise<SendOtpResponse> => {
    const fbUser = auth.currentUser;
    if (!fbUser) throw new Error('Sign in first');
    const token = await fbUser.getIdToken();
    const resp = await fetch('/api/auth/otp/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await resp.json()) as SendOtpResponse;
    if (!resp.ok) {
      throw new Error(data.error || 'Could not send verification code');
    }
    if (data.email) {
      setPendingEmailState(data.email);
    }
    if (data.verified) {
      setOtpVerified(true);
      await syncUserDocs(fbUser);
    }
    return data;
  }, [syncUserDocs]);

  const verifyOtpCode = useCallback(
    async (code: string) => {
      const fbUser = auth.currentUser;
      if (!fbUser) throw new Error('Sign in first');
      const token = await fbUser.getIdToken();
      const resp = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ code }),
      });
      const data = (await resp.json()) as { verified?: boolean; email?: string; error?: string };
      if (!resp.ok || !data.verified) {
        throw new Error(data.error || 'Verification failed');
      }
      if (data.email) {
        setPendingEmailState(data.email);
      }
      setOtpVerified(true);
      await syncUserDocs(fbUser);
    },
    [syncUserDocs]
  );

  const logout = useCallback(async () => {
    const fbUser = auth.currentUser;
    if (fbUser) {
      try {
        const token = await fbUser.getIdToken();
        await fetch('/api/auth/otp/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Proceed with Firebase sign-out regardless
      }
    }
    setOtpVerified(false);
    setPendingEmailState('');
    setProfile(null);
    setUserPrivate(null);
    await signOut(auth);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser || !otpVerified) return;
    await syncUserDocs(auth.currentUser);
  }, [otpVerified, syncUserDocs]);

  const isAuthenticated = Boolean(firebaseUser && otpVerified);
  const pendingVerification = Boolean(authReady && firebaseUser && !otpVerified);

  const isAdmin =
    isAuthenticated &&
    (Boolean(
      firebaseUser?.emailVerified &&
        firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
    ) ||
      userPrivate?.role === 'admin' ||
      profile?.role === 'admin');

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        userPrivate,
        authReady,
        isAuthenticated,
        pendingVerification,
        pendingEmail: pendingEmailState || userPrivate?.email || firebaseUser?.email || '',
        isAdmin,
        isBanned,
        banReason,
        authModalOpen,
        authError,
        openAuthModal,
        closeAuthModal,
        clearAuthError,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        resetPassword,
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
