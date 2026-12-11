import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Upload, Loader2, X, Plus, Mic } from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import { uploadFile } from '@/src/lib/upload';
import { clampList, clampStr, isValidHttpUrl } from '@/src/lib/validation';

type TagField = 'skills' | 'voiceTags' | 'equipment' | 'interests';

export default function EditProfile() {
  const navigate = useNavigate();
  const { isAuthenticated, profile, refreshProfile, openAuthModal } = useAuth();
  const [saving, setSaving] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [preferredCreditName, setPreferredCreditName] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [website, setWebsite] = useState('');
  const [resumeWebsite, setResumeWebsite] = useState('');
  const [pricingInfo, setPricingInfo] = useState('');
  const [lookingFor, setLookingFor] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [avatarUrl, setAvatarUrl] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [demoReelUrl, setDemoReelUrl] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [demoFile, setDemoFile] = useState<File | null>(null);

  const [tags, setTags] = useState<Record<TagField, string[]>>({
    skills: [],
    voiceTags: [],
    equipment: [],
    interests: [],
  });
  const [draftTag, setDraftTag] = useState<Record<TagField, string>>({
    skills: '',
    voiceTags: '',
    equipment: '',
    interests: '',
  });

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setPreferredCreditName(profile.preferredCreditName || profile.displayName || '');
    setBio(profile.bio || '');
    setLocation(profile.location || '');
    setWebsite(profile.website || '');
    setResumeWebsite(profile.resumeWebsite || '');
    setPricingInfo(profile.pricingInfo || '');
    setLookingFor(profile.lookingFor || '');
    setIsAvailable(profile.isAvailable !== false);
    setAvatarUrl(profile.avatarUrl || '');
    setCoverImageUrl(profile.coverImageUrl || '');
    setDemoReelUrl(profile.demoReelUrl || '');
    setTags({
      skills: profile.skills || [],
      voiceTags: profile.voiceTags || [],
      equipment: profile.equipment || [],
      interests: profile.interests || [],
    });
  }, [profile]);

  if (!isAuthenticated || !profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">Sign In To Edit Your Profile</h1>
        <button onClick={openAuthModal} className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-widest">
          Sign In / Create Account
        </button>
      </div>
    );
  }

  const addTag = (field: TagField) => {
    const val = draftTag[field].trim();
    if (!val || tags[field].includes(val)) return;
    setTags((prev) => ({ ...prev, [field]: [...prev[field], val].slice(0, 20) }));
    setDraftTag((prev) => ({ ...prev, [field]: '' }));
  };

  const removeTag = (field: TagField, val: string) => {
    setTags((prev) => ({ ...prev, [field]: prev[field].filter((t) => t !== val) }));
  };

  const handleSave = async () => {
    if (!displayName.trim()) {
      toast.error('Display name is required.');
      return;
    }
    for (const u of [website, resumeWebsite, avatarUrl, coverImageUrl, demoReelUrl]) {
      if (u.trim() && !isValidHttpUrl(u.trim())) {
        toast.error(`Invalid URL: ${u}`);
        return;
      }
    }

    setSaving(true);
    try {
      let nextAvatar = avatarUrl.trim();
      let nextCover = coverImageUrl.trim();
      let nextDemo = demoReelUrl.trim();

      if (avatarFile) {
        const up = await uploadFile(avatarFile);
        nextAvatar = up.file_url;
      }
      if (coverFile) {
        const up = await uploadFile(coverFile);
        nextCover = up.file_url;
      }
      if (demoFile) {
        const up = await uploadFile(demoFile);
        nextDemo = up.file_url;
      }

      try {
        await updateDoc(doc(db, 'public_profiles', profile.uid), {
          displayName: clampStr(displayName, 80),
          preferredCreditName: clampStr(preferredCreditName || displayName, 80),
          bio: clampStr(bio, 2000),
          location: clampStr(location, 120),
          website: clampStr(website, 300),
          resumeWebsite: clampStr(resumeWebsite, 300),
          pricingInfo: clampStr(pricingInfo, 500),
          lookingFor: clampStr(lookingFor, 500),
          isAvailable,
          avatarUrl: clampStr(nextAvatar, 500),
          coverImageUrl: clampStr(nextCover, 500),
          demoReelUrl: clampStr(nextDemo, 500),
          skills: clampList(tags.skills, 20),
          voiceTags: clampList(tags.voiceTags, 20),
          equipment: clampList(tags.equipment, 20),
          interests: clampList(tags.interests, 20),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `public_profiles/${profile.uid}`);
      }

      await refreshProfile();
      toast.success('Profile updated!');
      navigate(`/profile/${profile.uid}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const renderTagEditor = (label: string, field: TagField, placeholder: string) => (
    <div>
      <label className="text-xs text-muted-foreground block mb-2">{label}</label>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {tags[field].map((t) => (
          <span key={t} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary/10 border border-primary/25 text-primary text-xs">
            {t}
            <button onClick={() => removeTag(field, t)} className="hover:text-destructive" type="button">
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          value={draftTag[field]}
          onChange={(e) => setDraftTag((p) => ({ ...p, [field]: e.target.value }))}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTag(field))}
          placeholder={placeholder}
          className="flex-1 px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
        />
        <button
          type="button"
          onClick={() => addTag(field)}
          className="px-3 py-2 rounded-lg border border-border text-xs hover:border-primary/50 hover:text-primary"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <Link to={`/profile/${profile.uid}`} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-6">
        <ArrowLeft className="w-4 h-4" /> View Profile
      </Link>

      <div className="mb-8">
        <div className="eyebrow mb-3">Creator Identity</div>
        <h1 className="font-display text-4xl sm:text-5xl tracking-wide">Edit Profile</h1>
      </div>

      <div className="neon-card p-6 space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">Display Name *</label>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">Preferred Credit Name</label>
            <input value={preferredCreditName} onChange={(e) => setPreferredCreditName(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm" />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">Avatar Photo</label>
            <label className="flex items-center gap-2 p-3 rounded-lg border border-dashed border-border cursor-pointer hover:border-primary/50 text-xs text-muted-foreground">
              <Upload className="w-4 h-4 text-primary" />
              {avatarFile ? avatarFile.name : 'Upload avatar image'}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => setAvatarFile(e.target.files?.[0] || null)} />
            </label>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">Cover Banner</label>
            <label className="flex items-center gap-2 p-3 rounded-lg border border-dashed border-border cursor-pointer hover:border-primary/50 text-xs text-muted-foreground">
              <Upload className="w-4 h-4 text-primary" />
              {coverFile ? coverFile.name : 'Upload cover banner'}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => setCoverFile(e.target.files?.[0] || null)} />
            </label>
          </div>
        </div>

        <div>
          <label className="text-xs text-muted-foreground block mb-1.5">Demo Reel Audio (Upload or URL)</label>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="flex items-center gap-2 p-3 rounded-lg border border-dashed border-border cursor-pointer hover:border-primary/50 text-xs text-muted-foreground">
              <Mic className="w-4 h-4 text-primary" />
              {demoFile ? demoFile.name : 'Upload demo reel audio'}
              <input type="file" accept="audio/*" className="hidden" onChange={(e) => setDemoFile(e.target.files?.[0] || null)} />
            </label>
            <input
              value={demoReelUrl}
              onChange={(e) => setDemoReelUrl(e.target.value)}
              placeholder="Or paste demo audio URL..."
              className="px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
            />
          </div>
        </div>

        <div>
          <label className="text-xs text-muted-foreground block mb-1.5">Bio</label>
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={4} className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm resize-none" />
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">Location</label>
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Los Angeles, CA / Remote" className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">Website</label>
            <input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://..." className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">Voice Over Resume URL</label>
            <input value={resumeWebsite} onChange={(e) => setResumeWebsite(e.target.value)} placeholder="https://..." className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm" />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">Rates & Pricing Info</label>
            <input value={pricingInfo} onChange={(e) => setPricingInfo(e.target.value)} placeholder="e.g. $5/line, $150/hr" className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">Looking For</label>
            <input value={lookingFor} onChange={(e) => setLookingFor(e.target.value)} placeholder="Anime dubs, RPGs, narration" className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm" />
          </div>
        </div>

        {renderTagEditor('Skills', 'skills', 'Add skill (e.g. Voice Acting, Singing)')}
        {renderTagEditor('Voice Tags', 'voiceTags', 'Add voice tag (e.g. Tenor, British, Gritty)')}
        {renderTagEditor('Studio Equipment', 'equipment', 'Add gear (e.g. Neumann TLM 103, Scarlett 2i2)')}
        {renderTagEditor('Interests', 'interests', 'Add interest (e.g. Shonen Anime, Mecha)')}

        <label className="flex items-center gap-2.5 text-sm cursor-pointer pt-2">
          <input type="checkbox" checked={isAvailable} onChange={(e) => setIsAvailable(e.target.checked)} className="accent-[#2bdc70]" />
          <span>Currently available for casting & studio projects</span>
        </label>

        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-widest hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {saving ? 'Saving Profile...' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}
