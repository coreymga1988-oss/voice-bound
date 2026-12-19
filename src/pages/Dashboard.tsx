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
import { toast } from 'sonner';
import {
  collection,
  db,
  doc,
  getDocs,
  handleFirestoreError,
  limit,
  OperationType,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from '@/src/lib/db';
import { useAuth } from '@/src/lib/AuthContext';
import { formatRelativeTime } from '@/src/lib/dateUtils';
import { clampStr } from '@/src/lib/validation';
import DeleteAccountDialog from '@/src/components/studio/DeleteAccountDialog';
import DeleteProjectDialog from '@/src/components/projects/DeleteProjectDialog';
import type { Audition, Project } from '@/src/types/models';

type DashboardTab = 'overview' | 'account';

export default function Dashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: DashboardTab = searchParams.get('tab') === 'account' ? 'account' : 'overview';

  const {
    isAuthenticated,
    profile,
    userPrivate,
    pendingEmail,
    openAuthModal,
    refreshProfile,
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

  // Account: Password Change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<{ id: string; title: string } | null>(null);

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

  const currentAccountEmail = userPrivate?.email || pendingEmail || '';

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

    setSendingEmailCode(true);
    try {
      const resp = await fetch('/api/auth/email/send-change-code', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-PressPlay-Client': '1',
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

    setConfirmingEmail(true);
    try {
      const resp = await fetch('/api/auth/email/confirm-change', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-PressPlay-Client': '1',
        },
        body: JSON.stringify({ code: cleaned }),
      });
      const data = (await resp.json()) as { ok?: boolean; email?: string; error?: string };
      if (!resp.ok || !data.ok || !data.email) {
        throw new Error(data.error || 'Verification failed.');
      }

      await refreshProfile();
      setEmailStep('input');
      setEmailCode('');
      setNewEmail('');
      toast.success(`Account email updated to ${data.email}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update email address.');
    } finally {
      setConfirmingEmail(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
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
      const resp = await fetch('/api/auth/password/change', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-PressPlay-Client': '1',
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Could not update password.');
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated successfully.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSavingPassword(false);
    }
  };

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
                        <button
                          type="button"
                          onClick={() => setProjectToDelete({ id: proj.id, title: proj.title })}
                          className="px-2.5 py-1.5 rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10 transition-colors inline-flex items-center justify-center"
                          aria-label={`Delete ${proj.title}`}
                          title="Delete production"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
                    We will send a 6-digit verification code to confirm your new address. This updates both your login email and verification emails.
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
          </div>

          {/* Password & Security */}
          <div className="neon-card p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-2xl tracking-wide">Password & Role</h2>
                <p className="text-xs text-muted-foreground">
                  Studio Role: <span className="text-primary capitalize">{profile.role}</span>
                </p>
              </div>
            </div>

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
              <div className="flex justify-end pt-1">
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
                  Permanently remove your creator profile and login account.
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
      <DeleteProjectDialog
        project={projectToDelete}
        onClose={() => setProjectToDelete(null)}
        onDeleted={(deletedId) => {
          setMyProjects((prev) => prev.filter((p) => p.id !== deletedId));
          setMyAuditions((prev) => prev.filter((a) => a.projectId !== deletedId));
        }}
      />
    </div>
  );
}
