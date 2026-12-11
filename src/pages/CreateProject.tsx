import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Upload, Loader2 } from 'lucide-react';
import { collection, doc, increment, serverTimestamp, writeBatch } from 'firebase/firestore';
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import { uploadFile } from '@/src/lib/upload';
import { clampList, clampStr, isValidHttpUrl } from '@/src/lib/validation';
import type { PaymentType, ProjectType, RoleType } from '@/src/types/models';

const PROJECT_TYPES: { value: ProjectType; label: string }[] = [
  { value: 'animation', label: 'Animation / Anime Dub' },
  { value: 'videogame', label: 'Video Game' },
  { value: 'audio_drama', label: 'Audio Drama' },
  { value: 'visual_novel', label: 'Visual Novel' },
  { value: 'fandub', label: 'Fandub' },
  { value: 'audiobook', label: 'Audiobook' },
  { value: 'podcast', label: 'Podcast' },
  { value: 'short_film', label: 'Short Film' },
  { value: 'web_series', label: 'Web Series' },
  { value: 'music', label: 'Music' },
  { value: 'other', label: 'Other' },
];

const ROLE_TYPES: { value: RoleType; label: string }[] = [
  { value: 'voice_actor', label: 'Voice Actor' },
  { value: 'singer', label: 'Singer' },
  { value: 'audio_engineer', label: 'Audio Engineer' },
  { value: 'animator', label: 'Animator' },
  { value: 'video_editor', label: 'Video Editor' },
  { value: 'writer', label: 'Writer' },
  { value: 'musician', label: 'Musician' },
  { value: 'director', label: 'Director' },
  { value: 'producer', label: 'Producer' },
  { value: 'other', label: 'Other' },
];

interface DraftRole {
  name: string;
  roleType: RoleType;
  description: string;
  auditionLines: string;
  genderPreference: 'any' | 'male' | 'female' | 'non_binary';
  ageRange: string;
  paymentType: PaymentType;
  paymentAmount: string;
  imageFile: File | null;
}

export default function CreateProject() {
  const navigate = useNavigate();
  const { isAuthenticated, profile, loginWithGoogle } = useAuth();
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [projectType, setProjectType] = useState<ProjectType>('animation');
  const [paymentType, setPaymentType] = useState<PaymentType>('paid');
  const [budgetRange, setBudgetRange] = useState('');
  const [deadline, setDeadline] = useState('');
  const [isOriginal, setIsOriginal] = useState(true);
  const [inStudio, setInStudio] = useState(true);
  const [tagsRaw, setTagsRaw] = useState('');
  const [discordLink, setDiscordLink] = useState('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverUrl, setCoverUrl] = useState('');

  const [roles, setRoles] = useState<DraftRole[]>([
    {
      name: '',
      roleType: 'voice_actor',
      description: '',
      auditionLines: '',
      genderPreference: 'any',
      ageRange: '',
      paymentType: 'paid',
      paymentAmount: '',
      imageFile: null,
    },
  ]);

  if (!isAuthenticated || !profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">Sign In To Post A Casting Call</h1>
        <p className="text-sm text-muted-foreground">Create an account with Google to launch projects and review auditions.</p>
        <button
          onClick={loginWithGoogle}
          className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-widest"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const addRole = () => {
    setRoles((prev) => [
      ...prev,
      {
        name: '',
        roleType: 'voice_actor',
        description: '',
        auditionLines: '',
        genderPreference: 'any',
        ageRange: '',
        paymentType,
        paymentAmount: '',
        imageFile: null,
      },
    ]);
  };

  const updateRole = <K extends keyof DraftRole>(idx: number, key: K, val: DraftRole[K]) => {
    setRoles((prev) => prev.map((r, i) => (i === idx ? { ...r, [key]: val } : r)));
  };

  const removeRole = (idx: number) => {
    setRoles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async () => {
    if (!title.trim() || !description.trim()) {
      toast.error('Please enter a project title and description.');
      return;
    }
    const validRoles = roles.filter((r) => r.name.trim());
    if (validRoles.length === 0) {
      toast.error('Please add at least one role with a character or role name.');
      return;
    }
    if (coverUrl.trim() && !isValidHttpUrl(coverUrl.trim())) {
      toast.error('Invalid cover image URL.');
      return;
    }
    if (discordLink.trim() && !isValidHttpUrl(discordLink.trim())) {
      toast.error('Invalid Discord URL.');
      return;
    }

    setSaving(true);
    try {
      let finalCover = coverUrl.trim();
      if (coverFile) {
        const up = await uploadFile(coverFile);
        finalCover = up.file_url;
      }

      const roleImages = await Promise.all(
        validRoles.map(async (r) => {
          if (r.imageFile) {
            const up = await uploadFile(r.imageFile);
            return up.file_url;
          }
          return '';
        })
      );

      const batch = writeBatch(db);
      const projRef = doc(collection(db, 'projects'));
      const tags = clampList(
        tagsRaw
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        15,
        40
      );

      batch.set(projRef, {
        title: clampStr(title, 140),
        shortDescription: clampStr(shortDescription || description.slice(0, 180), 300),
        description: clampStr(description, 6000),
        coverImage: clampStr(finalCover, 500),
        projectType,
        isOriginal,
        paymentType,
        budgetRange: clampStr(budgetRange, 120),
        deadline: clampStr(deadline, 64),
        status: 'open',
        isFeatured: false,
        inStudio,
        tags,
        discordLink: clampStr(discordLink, 300),
        googleFormUrl: '',
        ownerUid: profile.uid,
        ownerName: clampStr(profile.displayName || 'Creator', 100),
        rolesCount: validRoles.length,
        submissionsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      validRoles.forEach((r, idx) => {
        const roleRef = doc(collection(db, 'projects', projRef.id, 'roles'));
        batch.set(roleRef, {
          projectId: projRef.id,
          name: clampStr(r.name, 100),
          description: clampStr(r.description, 2000),
          roleType: r.roleType,
          genderPreference: r.genderPreference,
          ageRange: clampStr(r.ageRange, 80),
          paymentType: r.paymentType,
          paymentAmount: clampStr(r.paymentAmount, 120),
          auditionLines: clampStr(r.auditionLines, 4000),
          roleImage: clampStr(roleImages[idx], 500),
          status: 'open',
          castUid: '',
          castUserName: '',
          submissionsCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      batch.update(doc(db, 'public_profiles', profile.uid), {
        projectsCount: increment(1),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'projects');
      }

      toast.success('Casting call published!');
      navigate(`/projects/${projRef.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to publish project.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-6">
        <ArrowLeft className="w-4 h-4" /> Back to Dashboard
      </Link>

      <div className="mb-8">
        <div className="eyebrow mb-3">Launch Production</div>
        <h1 className="font-display text-4xl sm:text-5xl tracking-wide">Post A Casting Call</h1>
      </div>

      <div className="space-y-6">
        <div className="neon-card p-6 space-y-4">
          <h2 className="font-display text-2xl tracking-wide">Project Details</h2>

          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">Cover Artwork (Upload or URL)</label>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-center p-4 border-2 border-dashed border-border rounded-xl cursor-pointer hover:border-primary/50 transition-colors">
                {coverFile ? (
                  <span className="text-xs text-primary truncate">{coverFile.name}</span>
                ) : (
                  <span className="text-xs text-muted-foreground flex items-center gap-2">
                    <Upload className="w-4 h-4" /> Upload cover image
                  </span>
                )}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => setCoverFile(e.target.files?.[0] || null)} />
              </label>
              <input
                value={coverUrl}
                onChange={(e) => setCoverUrl(e.target.value)}
                placeholder="Or paste cover image URL..."
                className="px-3 py-2 rounded-lg bg-secondary border border-border text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">Project Title *</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Cyberpunk Anime English Dub"
              className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">Short Summary</label>
            <input
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              placeholder="One-sentence hook displayed on casting cards"
              className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">Full Description *</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              placeholder="Synopsis, tone, recording requirements, and schedule..."
              className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-sm focus:outline-none focus:ring-1 focus:ring-primary resize-none"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">Project Type</label>
              <select
                value={projectType}
                onChange={(e) => setProjectType(e.target.value as ProjectType)}
                className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-sm"
              >
                {PROJECT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">Compensation</label>
              <select
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value as PaymentType)}
                className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-sm"
              >
                <option value="paid">Paid</option>
                <option value="unpaid">Unpaid</option>
                <option value="deferred">Deferred</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">Audition Deadline</label>
              <input
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">Budget Range</label>
              <input
                value={budgetRange}
                onChange={(e) => setBudgetRange(e.target.value)}
                placeholder="e.g. $100 - $300 per role"
                className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">Tags (comma separated)</label>
              <input
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="anime, sci-fi, dub, action"
                className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">Discord Link (optional)</label>
              <input
                value={discordLink}
                onChange={(e) => setDiscordLink(e.target.value)}
                placeholder="https://discord.gg/..."
                className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-2">
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={isOriginal}
                onChange={(e) => setIsOriginal(e.target.checked)}
                className="accent-[#2bdc70]"
              />
              <span>Original IP (uncheck for Fan Project)</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={inStudio}
                onChange={(e) => setInStudio(e.target.checked)}
                className="accent-[#2bdc70]"
              />
              <span>Sync workspace in Voice Studio</span>
            </label>
          </div>
        </div>

        {/* Roles */}
        <div className="neon-card p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl tracking-wide">Roles ({roles.length})</h2>
            <button
              onClick={addRole}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:border-primary/50 hover:text-primary transition-colors"
            >
              <Plus className="w-4 h-4" /> Add Role
            </button>
          </div>

          {roles.map((role, idx) => (
            <div key={idx} className="p-4 rounded-xl bg-secondary/40 border border-border space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-tech text-xs uppercase tracking-widest text-primary">Role {idx + 1}</span>
                {roles.length > 1 && (
                  <button
                    onClick={() => removeRole(idx)}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    aria-label="Remove role"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Role / Character Name *</label>
                  <input
                    value={role.name}
                    onChange={(e) => updateRole(idx, 'name', e.target.value)}
                    placeholder="Character name"
                    className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Role Type</label>
                  <select
                    value={role.roleType}
                    onChange={(e) => updateRole(idx, 'roleType', e.target.value as RoleType)}
                    className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
                  >
                    {ROLE_TYPES.map((rt) => (
                      <option key={rt.value} value={rt.value}>{rt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs text-muted-foreground block mb-1">Character / Role Image (optional)</label>
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-border text-xs text-muted-foreground cursor-pointer hover:border-primary/50">
                  <Upload className="w-3.5 h-3.5" />
                  {role.imageFile ? role.imageFile.name : 'Upload character image'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => updateRole(idx, 'imageFile', e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div>
                <label className="text-xs text-muted-foreground block mb-1">Description</label>
                <textarea
                  value={role.description}
                  onChange={(e) => updateRole(idx, 'description', e.target.value)}
                  rows={2}
                  placeholder="Personality, vocal tone, requirements..."
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm resize-none"
                />
              </div>

              <div>
                <label className="text-xs text-muted-foreground block mb-1">Audition Lines</label>
                <textarea
                  value={role.auditionLines}
                  onChange={(e) => updateRole(idx, 'auditionLines', e.target.value)}
                  rows={3}
                  placeholder="Sample lines with emotional direction..."
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm resize-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Gender</label>
                  <select
                    value={role.genderPreference}
                    onChange={(e) => updateRole(idx, 'genderPreference', e.target.value as DraftRole['genderPreference'])}
                    className="w-full px-2.5 py-2 rounded-lg bg-secondary border border-border text-xs"
                  >
                    <option value="any">Any</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="non_binary">Non-Binary</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Age Range</label>
                  <input
                    value={role.ageRange}
                    onChange={(e) => updateRole(idx, 'ageRange', e.target.value)}
                    placeholder="e.g. 20s"
                    className="w-full px-2.5 py-2 rounded-lg bg-secondary border border-border text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Payment</label>
                  <select
                    value={role.paymentType}
                    onChange={(e) => updateRole(idx, 'paymentType', e.target.value as PaymentType)}
                    className="w-full px-2.5 py-2 rounded-lg bg-secondary border border-border text-xs"
                  >
                    <option value="paid">Paid</option>
                    <option value="unpaid">Unpaid</option>
                    <option value="deferred">Deferred</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Rate</label>
                  <input
                    value={role.paymentAmount}
                    onChange={(e) => updateRole(idx, 'paymentAmount', e.target.value)}
                    placeholder="$150 flat"
                    className="w-full px-2.5 py-2 rounded-lg bg-secondary border border-border text-xs"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <button
          onClick={handleSubmit}
          disabled={saving}
          className="w-full py-3.5 rounded-xl bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-widest hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {saving ? 'Publishing Casting Call...' : 'Publish Casting Call'}
        </button>
      </div>
    </div>
  );
}
