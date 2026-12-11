import { useState, useEffect, useCallback } from 'react';
import { Navigate } from 'react-router-dom';
import { UserPlus, Mail, Copy, Trash2, Check, Loader2 } from 'lucide-react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import { formatRelativeTime } from '@/src/lib/dateUtils';
import { clampStr } from '@/src/lib/validation';
import type { StudioInvite } from '@/src/types/models';

export default function StudioInvitePage() {
  const { profile, isAdmin } = useAuth();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'member' | 'fan' | 'admin'>('member');
  const [invites, setInvites] = useState<StudioInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadInvites = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'invites'), orderBy('createdAt', 'desc'), limit(50)));
      setInvites(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudioInvite, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'invites');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadInvites();
  }, [loadInvites]);

  if (!isAdmin) {
    return <Navigate to="/studio" replace />;
  }

  const handleInvite = async () => {
    if (!profile || !email.trim()) return;
    setSending(true);
    try {
      await addDoc(collection(db, 'invites'), {
        email: clampStr(email.toLowerCase(), 200),
        role,
        invitedByUid: profile.uid,
        invitedByName: clampStr(profile.displayName, 100),
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      toast.success(`Studio invite recorded for ${email}`);
      setEmail('');
      await loadInvites();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'invites');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteInvite = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'invites', id));
      setInvites((prev) => prev.filter((i) => i.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `invites/${id}`);
    }
  };

  const studioUrl = `${window.location.origin}/studio`;

  const copyStudioLink = () => {
    navigator.clipboard.writeText(studioUrl);
    setCopied(true);
    toast.success('Studio link copied');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <span className="eyebrow">Administration</span>
          <h1 className="font-display text-4xl tracking-wide mt-1">Invite Voice Talent</h1>
        </div>

        <div className="neon-card p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Create Studio Invitation</h2>
              <p className="text-xs text-muted-foreground">
                Record a Google email invite and share the direct Voice Studio sign-in link.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Mail className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleInvite()}
                placeholder="voice.actor@email.com"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-secondary border border-border text-sm"
              />
            </div>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as typeof role)}
              className="px-3 py-2.5 rounded-lg bg-secondary border border-border text-sm"
            >
              <option value="member">Member</option>
              <option value="fan">Fan</option>
              <option value="admin">Admin</option>
            </select>
            <button
              onClick={handleInvite}
              disabled={sending || !email.trim()}
              className="px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-40"
            >
              {sending ? 'Saving...' : 'Create Invite'}
            </button>
          </div>

          <div className="pt-3 border-t border-border flex items-center justify-between gap-3 text-xs">
            <span className="text-muted-foreground truncate">Share onboarding link: {studioUrl}</span>
            <button
              onClick={copyStudioLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:border-primary/50 shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-primary" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
          </div>
        </div>

        <div className="neon-card p-6 space-y-3">
          <h2 className="font-tech text-xs uppercase tracking-widest text-primary">Sent Invitations</h2>
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : invites.length === 0 ? (
            <p className="text-xs text-muted-foreground">No invitations recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {invites.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-secondary/50 border border-border text-xs">
                  <div>
                    <p className="font-medium text-foreground">{inv.email}</p>
                    <p className="text-muted-foreground capitalize">
                      Role: {inv.role} · Status: {inv.status} · {formatRelativeTime(inv.createdAt)}
                    </p>
                  </div>
                  <button
                    onClick={() => handleDeleteInvite(inv.id)}
                    className="p-1.5 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
