import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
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
  expiresInMinutes?: number;
  error?: string;
  waitSeconds?: number;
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
  loginWithGoogle: () => Promise<void>;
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
  const [isBanned, setIsBanned] = useState(false);
  const [banReason, setBanReason] = useState<string | null>(null);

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
        return false;
      }
      const data = (await resp.json()) as { verified?: boolean };
      const isVerified = Boolean(data.verified);
      setOtpVerified(isVerified);
      return isVerified;
    } catch {
      setOtpVerified(false);
      return false;
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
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
        setProfile(null);
        setUserPrivate(null);
        setIsBanned(false);
        setBanReason(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [checkOtpStatus, syncUserDocs]);

  const loginWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const sendOtpCode = useCallback(async (): Promise<SendOtpResponse> => {
    const fbUser = auth.currentUser;
    if (!fbUser) throw new Error('Sign in with Google first');
    const token = await fbUser.getIdToken();
    const resp = await fetch('/api/auth/otp/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await resp.json()) as SendOtpResponse;
    if (!resp.ok) {
      throw new Error(data.error || 'Could not send verification code');
    }
    if (data.verified) {
      setOtpVerified(true);
      await syncUserDocs(fbUser);
    }
    return data;
  }, [syncUserDocs]);

  const verifyOtpCode = useCallback(async (code: string) => {
    const fbUser = auth.currentUser;
    if (!fbUser) throw new Error('Sign in with Google first');
    const token = await fbUser.getIdToken();
    const resp = await fetch('/api/auth/otp/verify', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code }),
    });
    const data = (await resp.json()) as { verified?: boolean; error?: string };
    if (!resp.ok || !data.verified) {
      throw new Error(data.error || 'Verification failed');
    }
    setOtpVerified(true);
    await syncUserDocs(fbUser);
  }, [syncUserDocs]);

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
    (Boolean(firebaseUser?.emailVerified && firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) ||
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
        pendingEmail: firebaseUser?.email || '',
        isAdmin,
        isBanned,
        banReason,
        loginWithGoogle,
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
