import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Save, Upload, Trash2, Loader2, ExternalLink } from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import { uploadFile } from '@/src/lib/upload';
import { clampStr } from '@/src/lib/validation';
import DeleteAccountDialog from '@/src/components/studio/DeleteAccountDialog';

export default function StudioProfile() {
  const { profile, userPrivate, refreshProfile } = useAuth();
  const [preferredCreditName, setPreferredCreditName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [resumeWebsite, setResumeWebsite] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setPreferredCreditName(profile.preferredCreditName || profile.displayName || '');
    setBio(profile.bio || '');
    setAvatarUrl(profile.avatarUrl || '');
    setResumeWebsite(profile.resumeWebsite || '');
  }, [profile]);

  if (!profile) return null;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const res = await uploadFile(file);
      setAvatarUrl(res.file_url);
      toast.success('Avatar uploaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateDoc(doc(db, 'public_profiles', profile.uid), {
        preferredCreditName: clampStr(preferredCreditName, 80),
        bio: clampStr(bio, 2000),
        avatarUrl: clampStr(avatarUrl, 500),
        resumeWebsite: clampStr(resumeWebsite, 300),
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
      toast.success('Studio profile saved');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `public_profiles/${profile.uid}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="eyebrow">Member Identity</span>
            <h1 className="font-display text-4xl tracking-wide mt-1">Studio Profile</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/profile/${profile.uid}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border text-xs hover:border-primary/50 whitespace-nowrap"
            >
              Public Profile <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <Link
              to="/dashboard?tab=account"
              className="px-3.5 py-2 rounded-lg border border-primary/40 text-primary text-xs hover:bg-primary/10 whitespace-nowrap"
            >
              Manage Account
            </Link>
            <Link
              to="/profile/edit"
              className="px-3.5 py-2 rounded-lg bg-secondary border border-border text-xs hover:border-primary/50 whitespace-nowrap"
            >
              Marketplace Settings
            </Link>
          </div>
        </div>

        <div className="neon-card p-6 space-y-5">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-primary/20 text-primary flex items-center justify-center font-bold text-2xl overflow-hidden shrink-0 border border-border">
              {avatarUrl ? (
                <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              ) : (
                profile.displayName.charAt(0).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-base">{profile.displayName}</p>
              <p className="text-xs text-muted-foreground">
                {userPrivate?.email || ''} · Role: <span className="text-primary capitalize">{profile.role}</span>
              </p>
              <label className="inline-flex items-center gap-1.5 mt-2 px-3 py-1.5 rounded-lg border border-border text-xs cursor-pointer hover:border-primary/50">
                <Upload className="w-3.5 h-3.5" />
                {uploadingAvatar ? 'Uploading...' : 'Upload New Avatar'}
                <input type="file" accept="image/*" onChange={handleAvatarUpload} className="sr-only" />
              </label>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Preferred Credit Name</label>
              <input
                value={preferredCreditName}
                onChange={(e) => setPreferredCreditName(e.target.value)}
                placeholder="How you want to appear in end credits"
                className="w-full px-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm"
              />
            </div>

            <div>
              <label className="text-xs text-muted-foreground block mb-1">Resume / Demo Reel Website</label>
              <input
                value={resumeWebsite}
                onChange={(e) => setResumeWebsite(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm"
              />
            </div>

            <div>
              <label className="text-xs text-muted-foreground block mb-1">Studio Bio</label>
              <textarea
                rows={4}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Vocal range, accents, microphone chain..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm"
              />
            </div>

            <button
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-40"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Saving...' : 'Save Studio Profile'}
            </button>
          </div>
        </div>

        {/* Danger Zone */}
        <div className="neon-card p-6 border-destructive/30 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold text-sm text-destructive">Danger Zone</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Permanently remove your creator profile and leave Voice Studio.
            </p>
          </div>
          <button
            onClick={() => setDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-destructive/40 text-xs font-medium text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete Account
          </button>
        </div>
      </div>

      <DeleteAccountDialog open={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </div>
  );
}
