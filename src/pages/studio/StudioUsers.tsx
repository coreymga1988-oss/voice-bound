import { useState, useEffect, useCallback } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  Users,
  Search,
  Edit2,
  Ban,
  ShieldCheck,
  X,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import { clampStr } from '@/src/lib/validation';
import { OnlineDot, usePresenceMap } from '@/src/components/studio/OnlineIndicator';
import type { BannedUser, PublicProfile, UserPrivate, UserRole } from '@/src/types/models';

export default function StudioUsers() {
  const { profile, isAdmin } = useAuth();
  const presenceMap = usePresenceMap(true);

  const [users, setUsers] = useState<PublicProfile[]>([]);
  const [privateMap, setPrivateMap] = useState<Record<string, UserPrivate>>({});
  const [banMap, setBanMap] = useState<Record<string, BannedUser>>({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Edit modal
  const [editing, setEditing] = useState<PublicProfile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [preferredCreditName, setPreferredCreditName] = useState('');
  const [role, setRole] = useState<UserRole>('member');
  const [bio, setBio] = useState('');
  const [resumeWebsite, setResumeWebsite] = useState('');
  const [saving, setSaving] = useState(false);

  // Ban modal
  const [banningUser, setBanningUser] = useState<PublicProfile | null>(null);
  const [banReason, setBanReason] = useState('Violation of studio guidelines');

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [pubSnap, privSnap, banSnap] = await Promise.all([
        getDocs(query(collection(db, 'public_profiles'), limit(100))),
        getDocs(query(collection(db, 'user_private'), limit(100))),
        getDocs(query(collection(db, 'banned_users'), limit(100))),
      ]);
      setUsers(pubSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PublicProfile, 'id'>) })));
      const pMap: Record<string, UserPrivate> = {};
      privSnap.docs.forEach((d) => {
        pMap[d.id] = { id: d.id, ...(d.data() as Omit<UserPrivate, 'id'>) };
      });
      setPrivateMap(pMap);

      const bMap: Record<string, BannedUser> = {};
      banSnap.docs.forEach((d) => {
        bMap[d.id] = { id: d.id, ...(d.data() as Omit<BannedUser, 'id'>) };
      });
      setBanMap(bMap);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'public_profiles');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!isAdmin) {
    return <Navigate to="/studio" replace />;
  }

  const openEdit = (u: PublicProfile) => {
    setEditing(u);
    setDisplayName(u.displayName);
    setPreferredCreditName(u.preferredCreditName || '');
    setRole(u.role);
    setBio(u.bio || '');
    setResumeWebsite(u.resumeWebsite || '');
  };

  const handleSaveUser = async () => {
    if (!editing || !displayName.trim()) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'public_profiles', editing.uid), {
        displayName: clampStr(displayName, 80),
        preferredCreditName: clampStr(preferredCreditName, 80),
        role,
        bio: clampStr(bio, 2000),
        resumeWebsite: clampStr(resumeWebsite, 300),
        updatedAt: serverTimestamp(),
      });
      if (privateMap[editing.uid]) {
        await updateDoc(doc(db, 'user_private', editing.uid), {
          role,
          updatedAt: serverTimestamp(),
        });
      }
      if (role === 'admin') {
        await setDoc(doc(db, 'admins', editing.uid), { uid: editing.uid, updatedAt: serverTimestamp() });
      } else {
        await deleteDoc(doc(db, 'admins', editing.uid)).catch(() => {});
      }
      setEditing(null);
      toast.success('Member updated');
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `public_profiles/${editing.uid}`);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmBan = async () => {
    if (!banningUser || !profile || !banReason.trim()) return;
    try {
      await setDoc(doc(db, 'banned_users', banningUser.uid), {
        uid: banningUser.uid,
        userName: clampStr(banningUser.displayName, 100),
        reason: clampStr(banReason, 500),
        bannedByUid: profile.uid,
        createdAt: serverTimestamp(),
      });
      if (privateMap[banningUser.uid]) {
        await updateDoc(doc(db, 'user_private', banningUser.uid), {
          banned: true,
          updatedAt: serverTimestamp(),
        });
      }
      setBanningUser(null);
      toast.success(`${banningUser.displayName} banned from Voice Studio`);
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `banned_users/${banningUser.uid}`);
    }
  };

  const handleUnban = async (uid: string) => {
    try {
      await deleteDoc(doc(db, 'banned_users', uid));
      if (privateMap[uid]) {
        await updateDoc(doc(db, 'user_private', uid), {
          banned: false,
          updatedAt: serverTimestamp(),
        });
      }
      toast.success('User unbanned');
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `banned_users/${uid}`);
    }
  };

  const filtered = users.filter((u) => {
    const email = privateMap[u.uid]?.email || '';
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      email.toLowerCase().includes(q) ||
      (u.preferredCreditName || '').toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="eyebrow">Administration</span>
            <h1 className="font-display text-4xl tracking-wide mt-1">User Management ({users.length})</h1>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, role..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-secondary border border-border text-sm"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((u) => {
              const email = privateMap[u.uid]?.email || '';
              const banned = Boolean(banMap[u.uid]);
              const isSelf = u.uid === profile?.uid;
              return (
                <div key={u.uid} className="neon-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="relative w-11 h-11 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-sm shrink-0 overflow-hidden">
                      {u.avatarUrl ? (
                        <img src={u.avatarUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      ) : (
                        u.displayName.charAt(0).toUpperCase()
                      )}
                      <OnlineDot online={presenceMap[u.uid]} className="absolute -bottom-0.5 -right-0.5 ring-2 ring-background" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={`/profile/${u.uid}`} className="font-semibold text-sm hover:text-primary">
                          {u.displayName}
                        </Link>
                        <span className="px-2 py-0.5 rounded-md bg-secondary border border-border text-[11px] uppercase tracking-wider text-primary font-tech">
                          {u.role}
                        </span>
                        {banned && (
                          <span className="px-2 py-0.5 rounded-md bg-destructive/15 border border-destructive/40 text-[11px] text-destructive font-semibold">
                            Banned
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {email}
                        {u.preferredCreditName && u.preferredCreditName !== u.displayName
                          ? ` · Credit: ${u.preferredCreditName}`
                          : ''}
                      </p>
                      {u.resumeWebsite && (
                        <a
                          href={u.resumeWebsite}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline mt-0.5"
                        >
                          Reel / Site <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => openEdit(u)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs hover:border-primary/50 hover:text-primary"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit
                    </button>
                    {!isSelf &&
                      (banned ? (
                        <button
                          onClick={() => handleUnban(u.uid)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/40 text-xs text-primary hover:bg-primary/10"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" /> Unban
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setBanningUser(u);
                            setBanReason('Violation of studio guidelines');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-destructive/40 text-xs text-destructive hover:bg-destructive/10"
                        >
                          <Ban className="w-3.5 h-3.5" /> Ban
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="neon-card p-10 text-center text-sm text-muted-foreground">
                <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
                No matching members found.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Edit User Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="font-display text-2xl tracking-wide">Edit Member</h2>
              <button onClick={() => setEditing(null)} className="p-1 text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-muted-foreground block mb-1">Display Name</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">Preferred Credit Name</label>
                <input
                  value={preferredCreditName}
                  onChange={(e) => setPreferredCreditName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">Studio Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
                >
                  <option value="user">User (Marketplace)</option>
                  <option value="fan">Fan</option>
                  <option value="member">Member (Studio Cast)</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">Resume / Demo Site</label>
                <input
                  value={resumeWebsite}
                  onChange={(e) => setResumeWebsite(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">Bio</label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg border border-border text-xs">
                Cancel
              </button>
              <button
                onClick={handleSaveUser}
                disabled={saving || !displayName.trim()}
                className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ban Modal */}
      {banningUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-destructive/40 bg-card p-6 space-y-4">
            <h2 className="font-display text-2xl text-destructive">Ban {banningUser.displayName}?</h2>
            <p className="text-xs text-muted-foreground">
              This prevents the user from posting studio messages, auditions, submissions, or entering Voice Studio.
            </p>
            <input
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="Reason for ban..."
              className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setBanningUser(null)} className="px-4 py-2 rounded-lg border border-border text-xs">
                Cancel
              </button>
              <button
                onClick={handleConfirmBan}
                disabled={!banReason.trim()}
                className="px-4 py-2 rounded-lg bg-destructive text-destructive-foreground text-xs font-semibold"
              >
                Confirm Ban
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
