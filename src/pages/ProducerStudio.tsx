import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Film,
  Mic,
  Users,
  BarChart3,
  Loader2,
  Star,
  CheckCircle2,
  UserPlus,
} from 'lucide-react';
import {
  addDoc,
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  handleFirestoreError,
  increment,
  limit,
  OperationType,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from '@/src/lib/db';
import { toast } from 'sonner';
import { useAuth } from '@/src/lib/AuthContext';
import { createNotification } from '@/src/lib/notifyUtils';
import { clampStr } from '@/src/lib/validation';
import DeleteProjectDialog from '@/src/components/projects/DeleteProjectDialog';
import type {
  Audition,
  AuditionStatus,
  Episode,
  EpisodeStatus,
  PaymentType,
  Project,
  ProjectStatus,
  Role,
  RoleType,
} from '@/src/types/models';

const AUDITION_STATUSES: AuditionStatus[] = ['pending', 'reviewed', 'shortlisted', 'cast', 'rejected'];
const EPISODE_STATUSES: EpisodeStatus[] = ['planned', 'casting', 'recording', 'editing', 'mixing', 'complete', 'released'];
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

export default function ProducerStudio() {
  const { id: projectId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { profile, isAdmin, authReady } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [auditions, setAuditions] = useState<Audition[]>([]);
  const [loading, setLoading] = useState(true);

  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'overview' | 'roles' | 'episodes' | 'auditions' | 'cast'>(
    initialTab === 'roles' || initialTab === 'episodes' || initialTab === 'auditions' || initialTab === 'cast'
      ? initialTab
      : 'overview'
  );
  const [selectedRoleId, setSelectedRoleId] = useState<string>('all');
  const [addingEpisode, setAddingEpisode] = useState(false);
  const [epTitle, setEpTitle] = useState('');
  const [epNumber, setEpNumber] = useState(1);

  // Add role form state
  const [addingRole, setAddingRole] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [roleType, setRoleType] = useState<RoleType>('voice_actor');
  const [roleDesc, setRoleDesc] = useState('');
  const [roleLines, setRoleLines] = useState('');
  const [roleGender, setRoleGender] = useState<'any' | 'male' | 'female' | 'non_binary'>('any');
  const [roleAge, setRoleAge] = useState('');
  const [rolePaymentType, setRolePaymentType] = useState<PaymentType>('paid');
  const [rolePaymentAmount, setRolePaymentAmount] = useState('');
  const [savingRole, setSavingRole] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const loadAll = useCallback(async () => {
    if (!projectId || !profile) return;
    setLoading(true);
    try {
      const projSnap = await getDoc(doc(db, 'projects', projectId));
      if (!projSnap.exists()) {
        navigate('/dashboard');
        return;
      }
      const projData = { id: projSnap.id, ...(projSnap.data() as Omit<Project, 'id'>) };
      if (projData.ownerUid !== profile.uid && !isAdmin) {
        navigate('/dashboard');
        return;
      }
      setProject(projData);

      const auditionsQuery = isAdmin
        ? query(collection(db, 'auditions'), where('projectId', '==', projectId), orderBy('createdAt', 'desc'), limit(100))
        : query(
            collection(db, 'auditions'),
            where('projectId', '==', projectId),
            where('projectOwnerUid', '==', projData.ownerUid),
            orderBy('createdAt', 'desc'),
            limit(100)
          );

      const [rolesSnap, epsSnap, audsSnap] = await Promise.all([
        getDocs(query(collection(db, 'projects', projectId, 'roles'), limit(50))),
        getDocs(query(collection(db, 'projects', projectId, 'episodes'), orderBy('episodeNumber', 'asc'), limit(50))),
        getDocs(auditionsQuery),
      ]);

      const rList = rolesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Role, 'id'>) }));
      const eList = epsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Episode, 'id'>) }));
      const aList = audsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Audition, 'id'>) }));
      setRoles(rList);
      setEpisodes(eList);
      setAuditions(aList);
      setEpNumber(eList.length + 1);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `projects/${projectId}`);
    } finally {
      setLoading(false);
    }
  }, [projectId, profile, isAdmin, navigate]);

  useEffect(() => {
    if (authReady && profile) {
      loadAll();
    } else if (authReady && !profile) {
      navigate('/');
    }
  }, [authReady, profile, loadAll, navigate]);

  const updateProjectStatus = async (status: ProjectStatus) => {
    if (!project) return;
    try {
      await updateDoc(doc(db, 'projects', project.id), { status, updatedAt: serverTimestamp() });
      setProject({ ...project, status });
      toast.success('Project status updated');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${project.id}`);
    }
  };

  const addEpisode = async () => {
    if (!project || !epTitle.trim()) {
      toast.error('Enter an episode title');
      return;
    }
    try {
      const ref = await addDoc(collection(db, 'projects', project.id, 'episodes'), {
        projectId: project.id,
        title: clampStr(epTitle, 140),
        episodeNumber: Math.max(1, Number(epNumber) || 1),
        status: 'planned',
        progress: 0,
        scriptProgress: 0,
        recordingProgress: 0,
        editingProgress: 0,
        releaseDate: '',
        youtubeUrl: '',
        notes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const created: Episode = {
        id: ref.id,
        projectId: project.id,
        title: clampStr(epTitle, 140),
        episodeNumber: Math.max(1, Number(epNumber) || 1),
        status: 'planned',
        progress: 0,
      };
      setEpisodes((prev) => [...prev, created]);
      setEpTitle('');
      setEpNumber((n) => n + 1);
      setAddingEpisode(false);
      toast.success('Episode added');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `projects/${project.id}/episodes`);
    }
  };

  const updateEpisodeField = async (epId: string, patch: Partial<Episode>) => {
    if (!project) return;
    try {
      await updateDoc(doc(db, 'projects', project.id, 'episodes', epId), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      setEpisodes((prev) => prev.map((e) => (e.id === epId ? { ...e, ...patch } : e)));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${project.id}/episodes/${epId}`);
    }
  };

  const deleteEpisode = async (epId: string) => {
    if (!project) return;
    try {
      await deleteDoc(doc(db, 'projects', project.id, 'episodes', epId));
      setEpisodes((prev) => prev.filter((e) => e.id !== epId));
      toast.success('Episode deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${project.id}/episodes/${epId}`);
    }
  };

  const updateAuditionStatus = async (aud: Audition, status: AuditionStatus) => {
    if (!project || !profile) return;
    try {
      await updateDoc(doc(db, 'auditions', aud.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      setAuditions((prev) => prev.map((a) => (a.id === aud.id ? { ...a, status } : a)));

      if (status === 'cast') {
        await updateDoc(doc(db, 'projects', project.id, 'roles', aud.roleId), {
          status: 'cast',
          castUid: aud.applicantUid,
          castUserName: aud.applicantName,
          updatedAt: serverTimestamp(),
        });
        setRoles((prev) =>
          prev.map((r) =>
            r.id === aud.roleId ? { ...r, status: 'cast', castUid: aud.applicantUid, castUserName: aud.applicantName } : r
          )
        );
        // Also add to Voice Studio CastRole tracker so the studio workspace stays in sync
        await addDoc(collection(db, 'projects', project.id, 'cast_roles'), {
          projectId: project.id,
          memberUid: aud.applicantUid,
          memberName: clampStr(aud.applicantName, 100),
          characterName: clampStr(aud.roleName || 'Cast Role', 100),
          notes: 'Cast via Producer Studio',
          trackerStatus: 'awaiting',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (aud.applicantUid !== profile.uid) {
        await createNotification({
          recipientUid: aud.applicantUid,
          senderUid: profile.uid,
          type: status === 'cast' ? 'cast_role' : 'audition_status',
          title: status === 'cast' ? `You were cast in ${project.title}!` : `Audition update: ${project.title}`,
          body: `Your audition for ${aud.roleName || 'a role'} is now marked "${status}".`,
          link: status === 'cast' && project.inStudio ? `/studio/projects/${project.id}` : `/projects/${project.id}`,
        });
      }
      toast.success(`Audition marked ${status}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `auditions/${aud.id}`);
    }
  };

  const updateAuditionRating = async (audId: string, rating: number) => {
    try {
      await updateDoc(doc(db, 'auditions', audId), {
        directorRating: rating,
        updatedAt: serverTimestamp(),
      });
      setAuditions((prev) => prev.map((a) => (a.id === audId ? { ...a, directorRating: rating } : a)));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `auditions/${audId}`);
    }
  };

  const addCastingRole = async () => {
    if (!project || !roleName.trim()) {
      toast.error('Enter a character or role name.');
      return;
    }
    setSavingRole(true);
    try {
      const payload = {
        projectId: project.id,
        name: clampStr(roleName, 100),
        description: clampStr(roleDesc, 2000),
        roleType,
        genderPreference: roleGender,
        ageRange: clampStr(roleAge, 80),
        paymentType: rolePaymentType,
        paymentAmount: clampStr(rolePaymentAmount, 120),
        auditionLines: clampStr(roleLines, 4000),
        roleImage: '',
        status: 'open' as const,
        castUid: '',
        castUserName: '',
        submissionsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'projects', project.id, 'roles'), payload);
      await updateDoc(doc(db, 'projects', project.id), {
        rolesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      setRoles((prev) => [
        ...prev,
        {
          id: ref.id,
          projectId: project.id,
          name: payload.name,
          description: payload.description,
          roleType: payload.roleType,
          genderPreference: payload.genderPreference,
          ageRange: payload.ageRange,
          paymentType: payload.paymentType,
          paymentAmount: payload.paymentAmount,
          auditionLines: payload.auditionLines,
          roleImage: '',
          status: 'open',
          submissionsCount: 0,
        },
      ]);
      setRoleName('');
      setRoleDesc('');
      setRoleLines('');
      setRoleAge('');
      setRolePaymentAmount('');
      setAddingRole(false);
      toast.success('Casting role added');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `projects/${project.id}/roles`);
    } finally {
      setSavingRole(false);
    }
  };

  const updateRoleStatus = async (roleId: string, nextStatus: Role['status']) => {
    if (!project) return;
    try {
      await updateDoc(doc(db, 'projects', project.id, 'roles', roleId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setRoles((prev) => prev.map((r) => (r.id === roleId ? { ...r, status: nextStatus } : r)));
      toast.success(`Role marked ${nextStatus}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${project.id}/roles/${roleId}`);
    }
  };

  const deleteRole = async (roleId: string) => {
    if (!project) return;
    try {
      await deleteDoc(doc(db, 'projects', project.id, 'roles', roleId));
      const nextCount = Math.max(0, roles.length - 1);
      await updateDoc(doc(db, 'projects', project.id), {
        rolesCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      setRoles((prev) => prev.filter((r) => r.id !== roleId));
      toast.success('Role deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${project.id}/roles/${roleId}`);
    }
  };

  if (loading || !project) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const overallProgress =
    episodes.length > 0
      ? Math.round(episodes.reduce((sum, e) => sum + (e.progress || 0), 0) / episodes.length)
      : 0;
  const castRoles = roles.filter((r) => r.status === 'cast');
  const filteredAuditions =
    selectedRoleId === 'all' ? auditions : auditions.filter((a) => a.roleId === selectedRoleId);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-6">
        <Link to="/dashboard" className="hover:text-primary inline-flex items-center gap-1.5">
          <ArrowLeft className="w-3.5 h-3.5" /> Dashboard
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">Producer Studio</span>
      </div>

      {/* Project Header */}
      <div className="neon-card p-6 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {project.coverImage && (
            <img src={project.coverImage} alt="" referrerPolicy="no-referrer" className="w-16 h-16 rounded-xl object-cover border border-border shrink-0" />
          )}
          <div className="min-w-0">
            <h1 className="font-display text-3xl tracking-wide truncate">{project.title}</h1>
            <p className="text-xs text-muted-foreground tabular-nums mt-0.5">
              {roles.length} roles · {auditions.length} auditions · {overallProgress}% episode progress
            </p>
            <div className="w-48 h-1.5 rounded-full bg-secondary mt-2 overflow-hidden">
              <div className="h-full bg-primary transition-all" style={{ width: `${overallProgress}%` }} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={project.status}
            onChange={(e) => updateProjectStatus(e.target.value as ProjectStatus)}
            className="px-3 py-2 rounded-lg bg-secondary border border-border text-xs font-medium capitalize"
          >
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="active">Active</option>
            <option value="on_hold">On Hold</option>
            <option value="closed">Closed</option>
            <option value="completed">Completed</option>
          </select>
          <Link
            to={`/projects/${project.id}`}
            className="px-3.5 py-2 rounded-lg border border-border text-xs font-medium hover:border-primary/50 hover:text-primary transition-colors"
          >
            Public Page
          </Link>
          <Link
            to={`/studio/projects/${project.id}`}
            className="px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            Voice Studio View
          </Link>
          <button
            type="button"
            onClick={() => setDeleteDialogOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-destructive/40 text-destructive text-xs font-medium hover:bg-destructive/10 transition-colors"
            title="Delete production"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl bg-secondary/60 border border-border mb-6 overflow-x-auto">
        {[
          { id: 'overview', label: 'Overview', icon: BarChart3 },
          { id: 'roles', label: `Roles (${roles.length})`, icon: UserPlus },
          { id: 'episodes', label: `Episodes (${episodes.length})`, icon: Film },
          { id: 'auditions', label: `Auditions (${auditions.length})`, icon: Mic },
          { id: 'cast', label: `Cast (${castRoles.length})`, icon: Users },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              const next = tab.id as typeof activeTab;
              setActiveTab(next);
              setSearchParams(next === 'overview' ? {} : { tab: next });
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === tab.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <tab.icon className="w-3.5 h-3.5" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Overview */}
      {activeTab === 'overview' && (
        <div className="grid sm:grid-cols-4 gap-4 tabular-nums">
          <div className="neon-card p-5">
            <p className="text-xs text-muted-foreground">Total Auditions</p>
            <p className="font-display text-4xl mt-1">{auditions.length}</p>
          </div>
          <div className="neon-card p-5">
            <p className="text-xs text-muted-foreground">Shortlisted</p>
            <p className="font-display text-4xl text-primary mt-1">
              {auditions.filter((a) => a.status === 'shortlisted').length}
            </p>
          </div>
          <div className="neon-card p-5">
            <p className="text-xs text-muted-foreground">Roles Cast</p>
            <p className="font-display text-4xl mt-1">
              {castRoles.length} / {roles.length}
            </p>
          </div>
          <div className="neon-card p-5">
            <p className="text-xs text-muted-foreground">Episodes Tracked</p>
            <p className="font-display text-4xl mt-1">{episodes.length}</p>
          </div>
        </div>
      )}

      {/* Casting Roles */}
      {activeTab === 'roles' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl tracking-wide">Casting Roles ({roles.length})</h2>
            <button
              onClick={() => setAddingRole((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Add Casting Role
            </button>
          </div>

          {(addingRole || roles.length === 0) && (
            <div className="neon-card p-5 space-y-4">
              <h3 className="font-tech text-xs uppercase tracking-widest text-primary">New Open Role</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Role / Character Name *</label>
                  <input
                    value={roleName}
                    onChange={(e) => setRoleName(e.target.value)}
                    placeholder="e.g. Akira (Lead)"
                    className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Role Type</label>
                  <select
                    value={roleType}
                    onChange={(e) => setRoleType(e.target.value as RoleType)}
                    className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
                  >
                    {ROLE_TYPES.map((rt) => (
                      <option key={rt.value} value={rt.value}>{rt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs text-muted-foreground block mb-1">Character / Role Description</label>
                <textarea
                  rows={2}
                  value={roleDesc}
                  onChange={(e) => setRoleDesc(e.target.value)}
                  placeholder="Vocal tone, personality, and expectations..."
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm resize-none"
                />
              </div>

              <div>
                <label className="text-xs text-muted-foreground block mb-1">Audition Lines</label>
                <textarea
                  rows={3}
                  value={roleLines}
                  onChange={(e) => setRoleLines(e.target.value)}
                  placeholder="Sample lines actors should record..."
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm resize-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Gender</label>
                  <select
                    value={roleGender}
                    onChange={(e) => setRoleGender(e.target.value as 'any' | 'male' | 'female' | 'non_binary')}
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
                    value={roleAge}
                    onChange={(e) => setRoleAge(e.target.value)}
                    placeholder="e.g. 20s"
                    className="w-full px-2.5 py-2 rounded-lg bg-secondary border border-border text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Pay Type</label>
                  <select
                    value={rolePaymentType}
                    onChange={(e) => setRolePaymentType(e.target.value as PaymentType)}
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
                    value={rolePaymentAmount}
                    onChange={(e) => setRolePaymentAmount(e.target.value)}
                    placeholder="$150 flat"
                    className="w-full px-2.5 py-2 rounded-lg bg-secondary border border-border text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                {roles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAddingRole(false)}
                    className="px-4 py-2 rounded-lg border border-border text-xs"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={addCastingRole}
                  disabled={savingRole}
                  className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  {savingRole ? 'Saving...' : 'Save Role'}
                </button>
              </div>
            </div>
          )}

          {roles.length > 0 && (
            <div className="space-y-3">
              {roles.map((r) => (
                <div key={r.id} className="neon-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-base">{r.name}</h3>
                      <p className="text-xs text-muted-foreground capitalize">
                        {r.roleType.replace(/_/g, ' ')} · {r.submissionsCount || 0} auditions
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={r.status}
                        onChange={(e) => updateRoleStatus(r.id, e.target.value as Role['status'])}
                        className="px-3 py-1.5 rounded-lg bg-secondary border border-border text-xs capitalize"
                      >
                        <option value="open">Open</option>
                        <option value="closed">Closed</option>
                        <option value="cast">Cast</option>
                      </select>
                      <button
                        onClick={() => deleteRole(r.id)}
                        className="p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        title="Delete role"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {r.description && <p className="text-xs text-muted-foreground">{r.description}</p>}
                  {r.auditionLines && (
                    <div className="p-3 rounded-lg bg-secondary/60 border border-border text-xs whitespace-pre-wrap">
                      {r.auditionLines}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Episodes */}
      {activeTab === 'episodes' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl tracking-wide">Episode Production Tracker</h2>
            <button
              onClick={() => setAddingEpisode((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Add Episode
            </button>
          </div>

          {addingEpisode && (
            <div className="neon-card p-4 grid sm:grid-cols-4 gap-3 items-end">
              <div className="sm:col-span-2">
                <label className="text-xs text-muted-foreground block mb-1">Episode Title</label>
                <input
                  value={epTitle}
                  onChange={(e) => setEpTitle(e.target.value)}
                  placeholder="Episode 1: Pilot"
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Number</label>
                <input
                  type="number"
                  min={1}
                  value={epNumber}
                  onChange={(e) => setEpNumber(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
                />
              </div>
              <button onClick={addEpisode} className="py-2 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium">
                Save Episode
              </button>
            </div>
          )}

          {episodes.length === 0 ? (
            <div className="neon-card p-8 text-center text-sm text-muted-foreground">
              No episodes added yet. Add your first episode to track script, recording, and mix progress.
            </div>
          ) : (
            <div className="space-y-3">
              {episodes.map((ep) => (
                <div key={ep.id} className="neon-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="font-tech text-[0.65rem] uppercase tracking-widest text-primary">
                        Episode {ep.episodeNumber}
                      </span>
                      <h3 className="font-semibold text-base">{ep.title}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={ep.status}
                        onChange={(e) => updateEpisodeField(ep.id, { status: e.target.value as EpisodeStatus })}
                        className="px-3 py-1.5 rounded-lg bg-secondary border border-border text-xs capitalize"
                      >
                        {EPISODE_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                      <button
                        onClick={() => deleteEpisode(ep.id)}
                        className="p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-muted-foreground">Overall Progress</span>
                        <span className="tabular-nums text-primary font-medium">{ep.progress}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={ep.progress}
                        onChange={(e) => updateEpisodeField(ep.id, { progress: Number(e.target.value) })}
                        className="w-full accent-[#2bdc70]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-muted-foreground">Recording</span>
                        <span className="tabular-nums">{ep.recordingProgress || 0}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={ep.recordingProgress || 0}
                        onChange={(e) => updateEpisodeField(ep.id, { recordingProgress: Number(e.target.value) })}
                        className="w-full accent-[#2bdc70]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-muted-foreground">Mixing / Editing</span>
                        <span className="tabular-nums">{ep.editingProgress || 0}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={ep.editingProgress || 0}
                        onChange={(e) => updateEpisodeField(ep.id, { editingProgress: Number(e.target.value) })}
                        className="w-full accent-[#2bdc70]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Auditions */}
      {activeTab === 'auditions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl tracking-wide">Audition Review</h2>
            <select
              value={selectedRoleId}
              onChange={(e) => setSelectedRoleId(e.target.value)}
              className="px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
            >
              <option value="all">All Roles ({auditions.length})</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({auditions.filter((a) => a.roleId === r.id).length})
                </option>
              ))}
            </select>
          </div>

          {filteredAuditions.length === 0 ? (
            <div className="neon-card p-8 text-center text-sm text-muted-foreground">
              No auditions received for this selection yet.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAuditions.map((aud) => (
                <div key={aud.id} className="neon-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <Link to={`/profile/${aud.applicantUid}`} className="font-semibold text-sm hover:text-primary">
                        {aud.applicantName}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        Role: <span className="text-foreground">{aud.roleName || 'Role'}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button key={star} onClick={() => updateAuditionRating(aud.id, star)} className="p-0.5">
                            <Star
                              className={`w-4 h-4 ${
                                (aud.directorRating || 0) >= star ? 'text-primary fill-primary' : 'text-muted-foreground'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <select
                        value={aud.status}
                        onChange={(e) => updateAuditionStatus(aud, e.target.value as AuditionStatus)}
                        className="px-3 py-1.5 rounded-lg bg-secondary border border-border text-xs capitalize"
                      >
                        {AUDITION_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {aud.audioUrl && (
                    <audio controls className="w-full h-9">
                      <source src={aud.audioUrl} />
                    </audio>
                  )}

                  {aud.note && (
                    <p className="text-xs text-muted-foreground bg-secondary/60 rounded-lg p-3">{aud.note}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Cast */}
      {activeTab === 'cast' && (
        <div className="space-y-3">
          {castRoles.length === 0 ? (
            <div className="neon-card p-8 text-center text-sm text-muted-foreground">
              No roles cast yet. Mark an audition as “Cast” in the Auditions tab to assign the role.
            </div>
          ) : (
            castRoles.map((r) => (
              <div key={r.id} className="neon-card p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />
                  <div>
                    <p className="font-semibold text-sm">{r.castUserName}</p>
                    <p className="text-xs text-muted-foreground">Cast as {r.name}</p>
                  </div>
                </div>
                {r.castUid && (
                  <Link
                    to={`/messages?to=${r.castUid}`}
                    className="px-3 py-1.5 rounded-lg border border-border text-xs hover:border-primary/50 hover:text-primary"
                  >
                    Message Actor
                  </Link>
                )}
              </div>
            ))
          )}
        </div>
      )}
      <DeleteProjectDialog
        project={deleteDialogOpen ? { id: project.id, title: project.title } : null}
        onClose={() => setDeleteDialogOpen(false)}
        onDeleted={() => navigate('/dashboard')}
      />
    </div>
  );
}
