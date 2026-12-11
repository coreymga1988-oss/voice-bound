import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus,
  FolderKanban,
  Mic,
  Clapperboard,
  Radio,
  ArrowRight,
  Loader2,
  Settings,
  User,
  Mail,
  KeyRound,
  Save,
  LogOut,
  Trash2,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import { collection, doc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { toast } from 'sonner';
import { auth, db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { formatFirebaseAuthError, useAuth } from '@/src/lib/AuthContext';
import { formatRelativeTime } from '@/src/lib/dateUtils';
import { clampStr } from '@/src/lib/validation';
import DeleteAccountDialog from '@/src/components/studio/DeleteAccountDialog';
import type { Audition, Project } from '@/src/types/models';

type DashboardTab = 'overview' | 'account';

export default function Dashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: DashboardTab = searchParams.get('tab') === 'account' ? 'account' : 'overview';

  const {
    isAuthenticated,
    firebaseUser,
    profile,
    userPrivate,
    pendingEmail,
    openAuthModal,
    refreshProfile,
    resetPassword,
    logout,
  } = useAuth();

  const [myProjects, setMyProjects] = useState<Project[]>([]);
  const [myAuditions, setMyAuditions] = useState<Audition[]>([]);
  const [loading, setLoading] = useState(true);

  // Account: Display Name & Credit Name
  const [displayName, setDisplayName] = useState('');
  const [preferredCreditName, setPreferredCreditName] = useState('');
  const [savingName, setSavingName] = useState(false);

  // Account: Email Change via 6-digit Brevo Code
  const [newEmail, setNewEmail] = useState('');
  const [emailStep, setEmailStep] = useState<'input' | 'verify'>('input');
  const [emailCode, setEmailCode] = useState('');
  const [sendingEmailCode, setSendingEmailCode] = useState(false);
  const [confirmingEmail, setConfirmingEmail] = useState(false);
  const [emailCooldown, setEmailCooldown] = useState(0);

  // Account: Firebase Auth login email / password (for email+password accounts)
  const [currentPasswordForEmail, setCurrentPasswordForEmail] = useState('');
  const [syncingAuthEmail, setSyncingAuthEmail] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    if (emailCooldown <= 0) return;
    const timer = setTimeout(() => setEmailCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [emailCooldown]);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setPreferredCreditName(profile.preferredCreditName || profile.displayName || '');
  }, [profile]);

  useEffect(() => {
    if (!profile?.uid) {
      setLoading(false);
      return;
    }
    const load = async () => {
      setLoading(true);
      try {
        const [projSnap, audSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'projects'),
              where('ownerUid', '==', profile.uid),
              orderBy('createdAt', 'desc'),
              limit(25)
            )
          ),
          getDocs(
            query(
              collection(db, 'auditions'),
              where('applicantUid', '==', profile.uid),
              orderBy('createdAt', 'desc'),
              limit(25)
            )
          ),
        ]);
        setMyProjects(projSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Project, 'id'>) })));
        setMyAuditions(audSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Audition, 'id'>) })));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'projects');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [profile?.uid]);

  if (!isAuthenticated || !profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">Sign In To Access Your Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Manage your casting calls, Producer Studio pipelines, auditions, and account settings.
        </p>
        <button
          onClick={openAuthModal}
          className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-widest"
        >
          Sign In / Create Account
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const switchTab = (tab: DashboardTab) => {
    if (tab === 'account') {
      setSearchParams({ tab: 'account' });
    } else {
      setSearchParams({});
    }
  };

  const currentAccountEmail = userPrivate?.email || pendingEmail || firebaseUser?.email || '';
  const providerIds = firebaseUser?.providerData?.map((p) => p.providerId) || [];
  const hasPasswordProvider = providerIds.includes('password');
  const hasGoogleProvider = providerIds.includes('google.com');

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDisplay = clampStr(displayName, 80);
    const cleanCredit = clampStr(preferredCreditName || cleanDisplay, 80);
    if (!cleanDisplay) {
      toast.error('Display name cannot be empty.');
      return;
    }

    setSavingName(true);
    try {
      await updateDoc(doc(db, 'public_profiles', profile.uid), {
        displayName: cleanDisplay,
        preferredCreditName: cleanCredit,
        updatedAt: serverTimestamp(),
      });
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName: cleanDisplay }).catch(() => {});
      }
      await refreshProfile();
      toast.success('Display name updated across Press Play.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `public_profiles/${profile.uid}`);
    } finally {
      setSavingName(false);
    }
  };

  const handleSendEmailCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      toast.error('Enter a valid email address.');
      return;
    }
    if (cleanEmail === currentAccountEmail.toLowerCase()) {
      toast.error('Enter a different email address than your current one.');
      return;
    }
    if (!auth.currentUser) return;

    setSendingEmailCode(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const resp = await fetch('/api/auth/email/send-change-code', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ newEmail: cleanEmail }),
      });
      const data = (await resp.json()) as { sent?: boolean; error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Could not send verification code.');
      }
      setEmailStep('verify');
      setEmailCode('');
      setEmailCooldown(30);
      toast.success(`6-digit verification code sent to ${cleanEmail}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send verification email.');
    } finally {
      setSendingEmailCode(false);
    }
  };

  const handleConfirmEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = emailCode.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      toast.error('Enter the 6-digit verification code sent to your new email.');
      return;
    }
    if (!auth.currentUser) return;

    setConfirmingEmail(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const resp = await fetch('/api/auth/email/confirm-change', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ code: cleaned }),
      });
      const data = (await resp.json()) as { ok?: boolean; email?: string; error?: string };
      if (!resp.ok || !data.ok || !data.email) {
        throw new Error(data.error || 'Verification failed.');
      }

      await updateDoc(doc(db, 'user_private', profile.uid), {
        email: clampStr(data.email, 200),
        updatedAt: serverTimestamp(),
      });

      await refreshProfile();
      setEmailStep('input');
      setEmailCode('');
      setNewEmail('');
      toast.success(`Email address updated to ${data.email}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update email address.');
    } finally {
      setConfirmingEmail(false);
    }
  };

  const handleSyncFirebaseAuthEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || !auth.currentUser.email) return;
    if (!currentAccountEmail || currentAccountEmail.toLowerCase() === auth.currentUser.email.toLowerCase()) {
      toast.error('Your login email already matches your account email.');
      return;
    }
    if (!currentPasswordForEmail) {
      toast.error('Enter your current password to confirm updating your sign-in email.');
      return;
    }
    setSyncingAuthEmail(true);
    try {
      const cred = EmailAuthProvider.credential(auth.currentUser.email, currentPasswordForEmail);
      await reauthenticateWithCredential(auth.currentUser, cred);
      await verifyBeforeUpdateEmail(auth.currentUser, currentAccountEmail);
      setCurrentPasswordForEmail('');
      toast.success(
        `Confirmation link sent to ${currentAccountEmail}. Click it to also switch your sign-in email.`
      );
    } catch (err) {
      toast.error(formatFirebaseAuthError(err));
    } finally {
      setSyncingAuthEmail(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || !auth.currentUser.email) return;
    if (newPassword.length < 6) {
      toast.error('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }
    if (!currentPassword) {
      toast.error('Enter your current password.');
      return;
    }

    setSavingPassword(true);
    try {
      const cred = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, cred);
      await updatePassword(auth.currentUser, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated successfully.');
    } catch (err) {
      toast.error(formatFirebaseAuthError(err));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSendPasswordReset = async () => {
    const target = firebaseUser?.email || currentAccountEmail;
    if (!target) return;
    try {
      await resetPassword(target);
      toast.success(`Password reset link sent to ${target}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send reset email.');
    }
  };

  const authEmailDiffersFromSiteEmail =
    hasPasswordProvider &&
    Boolean(firebaseUser?.email) &&
    Boolean(currentAccountEmail) &&
    firebaseUser!.email!.toLowerCase() !== currentAccountEmail.toLowerCase();

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <div className="eyebrow mb-3">Creator Hub</div>
          <h1 className="font-display text-4xl sm:text-5xl tracking-wide">
            Welcome Back, {profile.displayName}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/profile/edit"
            className="px-4 py-2 rounded-lg border border-border text-xs font-tech uppercase tracking-wider hover:border-primary/50 hover:text-primary transition-colors whitespace-nowrap"
          >
            Edit Bio & Skills
          </Link>
          <Link
            to="/studio"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-primary/40 text-primary text-xs font-tech uppercase tracking-wider hover:bg-primary/10 transition-colors whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5" /> Voice Studio
          </Link>
          <Link
            to="/create-project"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-tech font-bold uppercase tracking-wider hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> New Project
          </Link>
        </div>
      </div>

      {/* Dashboard Tabs */}
      <div className="flex items-center gap-2 border-b border-border mb-8">
        <button
          type="button"
          onClick={() => switchTab('overview')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-tech uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'overview'
              ? 'border-primary text-primary font-bold'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <FolderKanban className="w-3.5 h-3.5" /> Overview
        </button>
        <button
          type="button"
          onClick={() => switchTab('account')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-tech uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'account'
              ? 'border-primary text-primary font-bold'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Settings className="w-3.5 h-3.5" /> Account Settings
        </button>
      </div>

      {activeTab === 'overview' ? (
        <>
          <div className="grid sm:grid-cols-3 gap-4 mb-8 tabular-nums">
            <div className="neon-card p-5 flex items-center gap-4">
              <div className="w-11 h-11 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
                <FolderKanban className="w-5 h-5" />
              </div>
              <div>
                <p className="font-display text-3xl">{myProjects.length}</p>
                <p className="text-xs text-muted-foreground">My Productions</p>
              </div>
            </div>
            <div className="neon-card p-5 flex items-center gap-4">
              <div className="w-11 h-11 rounded-xl bg-accent/15 text-accent flex items-center justify-center">
                <Mic className="w-5 h-5" />
              </div>
              <div>
                <p className="font-display text-3xl">{myAuditions.length}</p>
                <p className="text-xs text-muted-foreground">Submitted Auditions</p>
              </div>
            </div>
            <div className="neon-card p-5 flex items-center gap-4">
              <div className="w-11 h-11 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
                <Clapperboard className="w-5 h-5" />
              </div>
              <div>
                <p className="font-display text-3xl">
                  {myAuditions.filter((a) => a.status === 'cast' || a.status === 'shortlisted').length}
                </p>
                <p className="text-xs text-muted-foreground">Shortlisted / Cast</p>
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-8">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-2xl tracking-wide">My Casting Calls</h2>
                <Link to="/create-project" className="text-xs text-primary hover:underline flex items-center gap-1">
                  Create new <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              {myProjects.length === 0 ? (
                <div className="neon-card p-8 text-center space-y-3">
                  <p className="text-sm text-muted-foreground">You haven’t launched any projects yet.</p>
                  <Link
                    to="/create-project"
                    className="inline-block px-4 py-2 rounded-lg border border-border text-xs font-medium hover:border-primary/50"
                  >
                    Create Your First Project
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {myProjects.map((proj) => (
                    <div key={proj.id} className="neon-card p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-semibold text-sm truncate">{proj.title}</h3>
                          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                            {proj.rolesCount || 0} roles · {proj.submissionsCount || 0} auditions ·{' '}
                            <span className="capitalize text-primary">{proj.status.replace('_', ' ')}</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Link
                          to={`/projects/${proj.id}`}
                          className="flex-1 text-center py-1.5 rounded-lg border border-border text-xs hover:border-primary/40 transition-colors"
                        >
                          Public Page
                        </Link>
                        <Link
                          to={`/producer/${proj.id}`}
                          className="flex-1 text-center py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-1"
                        >
                          <Clapperboard className="w-3.5 h-3.5" /> Producer Studio
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-2xl tracking-wide">My Auditions</h2>
                <Link to="/projects" className="text-xs text-primary hover:underline flex items-center gap-1">
                  Browse jobs <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              {myAuditions.length === 0 ? (
                <div className="neon-card p-8 text-center space-y-3">
                  <p className="text-sm text-muted-foreground">No auditions submitted yet.</p>
                  <Link
                    to="/projects"
                    className="inline-block px-4 py-2 rounded-lg border border-border text-xs font-medium hover:border-primary/50"
                  >
                    Browse Casting Calls
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {myAuditions.map((aud) => (
                    <div key={aud.id} className="neon-card p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            to={`/projects/${aud.projectId}`}
                            className="font-semibold text-sm hover:text-primary truncate block"
                          >
                            {aud.projectTitle || 'Casting Project'} {aud.roleName ? `— ${aud.roleName}` : ''}
                          </Link>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Submitted {formatRelativeTime(aud.createdAt)}
                          </p>
                        </div>
                        <span className="font-tech text-[0.65rem] uppercase tracking-wider text-primary capitalize shrink-0">
                          {aud.status}
                        </span>
                      </div>
                      {aud.audioUrl && (
                        <audio controls className="w-full h-8">
                          <source src={aud.audioUrl} />
                        </audio>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Display Name & Identity */}
          <form onSubmit={handleSaveName} className="neon-card p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-2xl tracking-wide">Display Name & Credit</h2>
                <p className="text-xs text-muted-foreground">
                  Shown on casting calls, chat, auditions, and end credits.
                </p>
              </div>
            </div>

            <div>
              <label className="text-xs text-muted-foreground block mb-1">Display Name *</label>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={80}
                required
                placeholder="Your creator display name"
                className="w-full px-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="text-xs text-muted-foreground block mb-1">Preferred Credit Name</label>
              <input
                value={preferredCreditName}
                onChange={(e) => setPreferredCreditName(e.target.value)}
                maxLength={80}
                placeholder="How you appear in Voice Studio credits"
                className="w-full px-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm focus:outline-none focus:border-primary"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <Link
                to={`/profile/${profile.uid}`}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary"
              >
                View Public Profile <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <button
                type="submit"
                disabled={savingName}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-tech font-bold uppercase tracking-wider hover:opacity-90 disabled:opacity-40"
              >
                {savingName ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {savingName ? 'Saving...' : 'Save Name'}
              </button>
            </div>
          </form>

          {/* Email Address Management */}
          <div className="neon-card p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-2xl tracking-wide">Account Email Address</h2>
                <p className="text-xs text-muted-foreground truncate">
                  Current: <span className="text-foreground font-medium">{currentAccountEmail || 'Not set'}</span>
                </p>
              </div>
            </div>

            {emailStep === 'input' ? (
              <form onSubmit={handleSendEmailCode} className="space-y-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">New Email Address</label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="new-email@example.com"
                    maxLength={200}
                    required
                    className="w-full px-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm focus:outline-none focus:border-primary"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1.5 leading-relaxed">
                    We will send a 6-digit verification code to confirm the new address. Future login verification codes will go here.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={sendingEmailCode || !newEmail.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-tech font-bold uppercase tracking-wider hover:opacity-90 disabled:opacity-40"
                >
                  {sendingEmailCode ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  {sendingEmailCode ? 'Sending Code...' : 'Send 6-Digit Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmEmailChange} className="space-y-3">
                <div className="p-3 rounded-lg bg-secondary/70 border border-border text-xs text-muted-foreground">
                  Enter the 6-digit code sent to <span className="text-foreground font-medium">{newEmail.trim().toLowerCase()}</span>.
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">6-Digit Verification Code</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={emailCode}
                    onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-secondary border border-border font-mono text-base tracking-[0.3em] focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={confirmingEmail || emailCode.length !== 6}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-tech font-bold uppercase tracking-wider hover:opacity-90 disabled:opacity-40"
                  >
                    {confirmingEmail ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    {confirmingEmail ? 'Verifying...' : 'Verify & Update Email'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendEmailCode()}
                    disabled={sendingEmailCode || emailCooldown > 0}
                    className="px-3.5 py-2.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground disabled:opacity-40"
                  >
                    {emailCooldown > 0 ? `Resend (${emailCooldown}s)` : 'Resend'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmailStep('input');
                      setEmailCode('');
                    }}
                    className="px-3 py-2.5 text-xs text-muted-foreground hover:text-destructive"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {authEmailDiffersFromSiteEmail && (
              <form onSubmit={handleSyncFirebaseAuthEmail} className="pt-3 border-t border-border space-y-2.5">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Want to sign in with <span className="text-foreground font-medium">{currentAccountEmail}</span> too? Enter your password to send a Firebase sign-in update link:
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="password"
                    value={currentPasswordForEmail}
                    onChange={(e) => setCurrentPasswordForEmail(e.target.value)}
                    placeholder="Current password"
                    className="flex-1 min-w-[160px] px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                  />
                  <button
                    type="submit"
                    disabled={syncingAuthEmail}
                    className="px-4 py-2 rounded-lg border border-primary/40 text-primary text-xs font-medium hover:bg-primary/10 disabled:opacity-40"
                  >
                    {syncingAuthEmail ? 'Sending...' : 'Sync Login Email'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Password & Sign-In Methods */}
          <div className="neon-card p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-2xl tracking-wide">Security & Sign-In</h2>
                <p className="text-xs text-muted-foreground">
                  Connected:{' '}
                  <span className="text-foreground font-medium">
                    {[hasGoogleProvider && 'Google', hasPasswordProvider && 'Email & Password']
                      .filter(Boolean)
                      .join(', ') || 'Firebase Account'}
                  </span>
                  {' · '}Role: <span className="text-primary capitalize">{profile.role}</span>
                </p>
              </div>
            </div>

            {hasPasswordProvider ? (
              <form onSubmit={handleChangePassword} className="space-y-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Current Password</label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2 rounded-lg bg-secondary border border-border text-sm"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">New Password</label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full px-3.5 py-2 rounded-lg bg-secondary border border-border text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Confirm Password</label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat new password"
                      className="w-full px-3.5 py-2 rounded-lg bg-secondary border border-border text-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSendPasswordReset}
                    className="text-xs text-muted-foreground hover:text-primary"
                  >
                    Send password reset email instead
                  </button>
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-tech font-bold uppercase tracking-wider hover:opacity-90 disabled:opacity-40"
                  >
                    {savingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {savingPassword ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3 text-xs text-muted-foreground leading-relaxed">
                <p>
                  You sign in using <span className="text-foreground font-medium">Google</span> with a 6-digit Press Play email verification code.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    to="/profile/edit"
                    className="px-4 py-2 rounded-lg border border-border text-foreground hover:border-primary/50 transition-colors"
                  >
                    Edit Voice Reels & Bio
                  </Link>
                  <Link
                    to="/studio/profile"
                    className="px-4 py-2 rounded-lg border border-border text-foreground hover:border-primary/50 transition-colors"
                  >
                    Voice Studio Profile
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Session & Account Removal */}
          <div className="neon-card p-6 flex flex-col justify-between gap-6 border-destructive/30">
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-2xl tracking-wide">Session & Account Actions</h2>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  Your 6-digit email verification stays active on this browser until you sign out.
                </p>
              </div>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-secondary text-xs font-medium hover:border-primary/50 transition-colors"
              >
                <LogOut className="w-4 h-4" /> Sign Out of Account
              </button>
            </div>

            <div className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold text-sm text-destructive">Delete Account</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Permanently remove your creator profile and private account data.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-destructive/40 text-xs font-medium text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Account
              </button>
            </div>
          </div>
        </div>
      )}

      <DeleteAccountDialog open={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </div>
  );
}
