import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  Users,
  Mic,
  CheckSquare,
  Upload,
  Download,
  Trash2,
  Plus,
  Loader2,
  AlertTriangle,
  ExternalLink,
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
import { formatRelativeTime, formatShortDateET, isDeadlinePast } from '@/src/lib/dateUtils';
import { createNotification } from '@/src/lib/notifyUtils';
import { formatFileSize, uploadFile } from '@/src/lib/upload';
import { clampStr } from '@/src/lib/validation';
import RoleCard from '@/src/components/projects/RoleCard';
import AuditionModal from '@/src/components/projects/AuditionModal';
import type {
  Audition,
  CastRole,
  LineSubmission,
  ProductionMaterial,
  Project,
  PublicProfile,
  Role,
  TrackerStatus,
} from '@/src/types/models';

const TRACKER_STATUS_STYLES: Record<TrackerStatus, string> = {
  awaiting: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
  submitted: 'text-sky-300 bg-sky-500/10 border-sky-500/30',
  need_redos: 'text-red-300 bg-red-500/10 border-red-500/30',
  mixed: 'text-primary bg-primary/10 border-primary/30',
};

const TRACKER_LABELS: Record<TrackerStatus, string> = {
  awaiting: 'Awaiting Lines',
  submitted: 'Submitted',
  need_redos: 'Need Redos',
  mixed: 'Mixed / Final',
};

function getEmbeddedFormUrl(url?: string): string | null {
  if (!url?.trim()) return null;
  try {
    const u = new URL(url.trim());
    if (u.hostname.includes('docs.google.com') && !u.searchParams.has('embedded')) {
      u.searchParams.set('embedded', 'true');
    }
    return u.toString();
  } catch {
    return null;
  }
}

export default function StudioProjectDetail() {
  const { id: projectId = '' } = useParams();
  const navigate = useNavigate();
  const { profile, isAdmin, authReady } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [myAuditions, setMyAuditions] = useState<Audition[]>([]);
  const [auditionRole, setAuditionRole] = useState<Role | null>(null);
  const [materials, setMaterials] = useState<ProductionMaterial[]>([]);
  const [castRoles, setCastRoles] = useState<CastRole[]>([]);
  const [submissions, setSubmissions] = useState<LineSubmission[]>([]);
  const [studioUsers, setStudioUsers] = useState<PublicProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'materials' | 'auditions' | 'cast' | 'submissions' | 'tracker'>('materials');

  // Materials upload form
  const [matDesc, setMatDesc] = useState('');
  const [matUrl, setMatUrl] = useState('');
  const [matName, setMatName] = useState('');
  const [uploadingMat, setUploadingMat] = useState(false);

  // Cast assignment form
  const [castUid, setCastUid] = useState('');
  const [characterName, setCharacterName] = useState('');
  const [castNotes, setCastNotes] = useState('');
  const [addingCast, setAddingCast] = useState(false);

  // Submission form
  const [subCastRoleId, setSubCastRoleId] = useState('');
  const [subNotes, setSubNotes] = useState('');
  const [subUrl, setSubUrl] = useState('');
  const [subFileName, setSubFileName] = useState('');
  const [uploadingSub, setUploadingSub] = useState(false);

  const loadAll = useCallback(async () => {
    if (!projectId || !profile) return;
    setLoading(true);
    try {
      const projSnap = await getDoc(doc(db, 'projects', projectId));
      if (!projSnap.exists()) {
        navigate('/studio/projects');
        return;
      }
      const projData = { id: projSnap.id, ...(projSnap.data() as Omit<Project, 'id'>) };
      setProject(projData);

      const isManager = isAdmin || projData.ownerUid === profile.uid;
      const submissionsQuery = isManager
        ? query(collection(db, 'projects', projectId, 'submissions'), orderBy('createdAt', 'desc'), limit(100))
        : query(
            collection(db, 'projects', projectId, 'submissions'),
            where('memberUid', '==', profile.uid),
            orderBy('createdAt', 'desc'),
            limit(50)
          );

      const [matSnap, castSnap, subSnap, usersSnap, rolesSnap, myAudsSnap] = await Promise.all([
        getDocs(query(collection(db, 'projects', projectId, 'materials'), orderBy('createdAt', 'desc'), limit(60))),
        getDocs(query(collection(db, 'projects', projectId, 'cast_roles'), orderBy('createdAt', 'asc'), limit(100))),
        getDocs(submissionsQuery),
        getDocs(query(collection(db, 'public_profiles'), limit(100))),
        getDocs(query(collection(db, 'projects', projectId, 'roles'), limit(50))),
        getDocs(
          query(
            collection(db, 'auditions'),
            where('projectId', '==', projectId),
            where('applicantUid', '==', profile.uid),
            limit(50)
          )
        ).catch(() => null),
      ]);

      setMaterials(matSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductionMaterial, 'id'>) })));
      setCastRoles(castSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CastRole, 'id'>) })));
      setSubmissions(subSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LineSubmission, 'id'>) })));
      setStudioUsers(usersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PublicProfile, 'id'>) })));
      setRoles(rolesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Role, 'id'>) })));
      setMyAuditions(
        myAudsSnap ? myAudsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Audition, 'id'>) })) : []
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `projects/${projectId}`);
    } finally {
      setLoading(false);
    }
  }, [projectId, profile, isAdmin, navigate]);

  useEffect(() => {
    if (authReady && profile) loadAll();
  }, [authReady, profile, loadAll]);

  if (loading || !project || !profile) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const isManager = isAdmin || project.ownerUid === profile.uid;
  const overdue = project.status !== 'completed' && project.status !== 'closed' && isDeadlinePast(project.deadline);
  const myCastRoles = castRoles.filter((c) => c.memberUid === profile.uid);
  const embeddedForm = getEmbeddedFormUrl(project.googleFormUrl);

  const handleMaterialFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMat(true);
    try {
      const res = await uploadFile(file);
      await addDoc(collection(db, 'projects', projectId, 'materials'), {
        projectId,
        fileName: clampStr(res.file_name, 200),
        fileUrl: clampStr(res.file_url, 600),
        fileType: clampStr(res.file_type, 100),
        fileSize: res.file_size,
        description: clampStr(matDesc, 500),
        uploadedByUid: profile.uid,
        uploadedByName: clampStr(profile.displayName, 100),
        createdAt: serverTimestamp(),
      });
      setMatDesc('');
      toast.success('Material uploaded');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingMat(false);
    }
  };

  const handleMaterialUrlAdd = async () => {
    if (!matName.trim() || !matUrl.trim()) {
      toast.error('Enter material title and URL');
      return;
    }
    try {
      await addDoc(collection(db, 'projects', projectId, 'materials'), {
        projectId,
        fileName: clampStr(matName, 200),
        fileUrl: clampStr(matUrl, 600),
        fileType: 'external/link',
        fileSize: 0,
        description: clampStr(matDesc, 500),
        uploadedByUid: profile.uid,
        uploadedByName: clampStr(profile.displayName, 100),
        createdAt: serverTimestamp(),
      });
      setMatName('');
      setMatUrl('');
      setMatDesc('');
      toast.success('Material link added');
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}/materials`);
    }
  };

  const deleteMaterial = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'projects', projectId, 'materials', id));
      setMaterials((prev) => prev.filter((m) => m.id !== id));
      toast.success('Material removed');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${projectId}/materials/${id}`);
    }
  };

  const assignCastRole = async () => {
    if (!castUid || !characterName.trim()) {
      toast.error('Select a studio member and character name');
      return;
    }
    const targetUser = studioUsers.find((u) => u.uid === castUid);
    if (!targetUser) return;
    setAddingCast(true);
    try {
      await addDoc(collection(db, 'projects', projectId, 'cast_roles'), {
        projectId,
        memberUid: targetUser.uid,
        memberName: clampStr(targetUser.displayName, 100),
        characterName: clampStr(characterName, 100),
        notes: clampStr(castNotes, 1000),
        trackerStatus: 'awaiting',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (targetUser.uid !== profile.uid) {
        await createNotification({
          recipientUid: targetUser.uid,
          senderUid: profile.uid,
          type: 'cast_role',
          title: `Cast in ${project.title}`,
          body: `You were assigned the role of ${characterName}. Check Voice Studio for script materials.`,
          link: `/studio/projects/${projectId}`,
        });
      }
      setCastUid('');
      setCharacterName('');
      setCastNotes('');
      toast.success('Cast role assigned');
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}/cast_roles`);
    } finally {
      setAddingCast(false);
    }
  };

  const deleteCastRole = async (roleId: string) => {
    try {
      await deleteDoc(doc(db, 'projects', projectId, 'cast_roles', roleId));
      setCastRoles((prev) => prev.filter((c) => c.id !== roleId));
      toast.success('Cast assignment removed');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${projectId}/cast_roles/${roleId}`);
    }
  };

  const updateTrackerStatus = async (role: CastRole, nextStatus: TrackerStatus) => {
    try {
      await updateDoc(doc(db, 'projects', projectId, 'cast_roles', role.id), {
        trackerStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setCastRoles((prev) => prev.map((r) => (r.id === role.id ? { ...r, trackerStatus: nextStatus } : r)));
      if (role.memberUid !== profile.uid) {
        await createNotification({
          recipientUid: role.memberUid,
          senderUid: profile.uid,
          type: 'tracker_status',
          title: `${project.title} — ${role.characterName}`,
          body: `Your line status is now marked "${TRACKER_LABELS[nextStatus]}".`,
          link: `/studio/projects/${projectId}`,
        });
      }
      toast.success(`Marked ${TRACKER_LABELS[nextStatus]}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${projectId}/cast_roles/${role.id}`);
    }
  };

  const handleSubmissionFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSub(true);
    try {
      const res = await uploadFile(file);
      const selectedRole = castRoles.find((r) => r.id === subCastRoleId);
      await addDoc(collection(db, 'projects', projectId, 'submissions'), {
        projectId,
        castRoleId: selectedRole?.id || '',
        memberUid: profile.uid,
        memberName: clampStr(profile.displayName, 100),
        characterName: clampStr(selectedRole?.characterName || '', 100),
        fileName: clampStr(res.file_name, 200),
        fileUrl: clampStr(res.file_url, 600),
        fileType: clampStr(res.file_type, 100),
        fileSize: res.file_size,
        notes: clampStr(subNotes, 1000),
        createdAt: serverTimestamp(),
      });
      if (selectedRole && (selectedRole.memberUid === profile.uid || isManager)) {
        await updateDoc(doc(db, 'projects', projectId, 'cast_roles', selectedRole.id), {
          trackerStatus: 'submitted',
          updatedAt: serverTimestamp(),
        });
      }
      setSubNotes('');
      toast.success('Lines submitted to studio!');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingSub(false);
    }
  };

  const handleSubmissionUrl = async () => {
    if (!subUrl.trim()) {
      toast.error('Paste an audio or submission link');
      return;
    }
    const selectedRole = castRoles.find((r) => r.id === subCastRoleId);
    try {
      await addDoc(collection(db, 'projects', projectId, 'submissions'), {
        projectId,
        castRoleId: selectedRole?.id || '',
        memberUid: profile.uid,
        memberName: clampStr(profile.displayName, 100),
        characterName: clampStr(selectedRole?.characterName || '', 100),
        fileName: clampStr(subFileName || 'External Line Take', 200),
        fileUrl: clampStr(subUrl, 600),
        fileType: 'audio/external',
        fileSize: 0,
        notes: clampStr(subNotes, 1000),
        createdAt: serverTimestamp(),
      });
      if (selectedRole && (selectedRole.memberUid === profile.uid || isManager)) {
        await updateDoc(doc(db, 'projects', projectId, 'cast_roles', selectedRole.id), {
          trackerStatus: 'submitted',
          updatedAt: serverTimestamp(),
        });
      }
      setSubUrl('');
      setSubFileName('');
      setSubNotes('');
      toast.success('Line link submitted!');
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}/submissions`);
    }
  };

  const deleteSubmission = async (subId: string) => {
    try {
      await deleteDoc(doc(db, 'projects', projectId, 'submissions', subId));
      setSubmissions((prev) => prev.filter((s) => s.id !== subId));
      toast.success('Submission deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${projectId}/submissions/${subId}`);
    }
  };

  const trackerStats = {
    awaiting: castRoles.filter((c) => c.trackerStatus === 'awaiting').length,
    submitted: castRoles.filter((c) => c.trackerStatus === 'submitted').length,
    need_redos: castRoles.filter((c) => c.trackerStatus === 'need_redos').length,
    mixed: castRoles.filter((c) => c.trackerStatus === 'mixed').length,
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link to="/studio/projects" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary">
            <ArrowLeft className="w-3.5 h-3.5" /> Studio Projects
          </Link>
          <div className="flex items-center gap-2">
            <Link to={`/projects/${project.id}`} className="text-xs text-muted-foreground hover:text-primary">
              Public Listing
            </Link>
            {isManager && (
              <Link
                to={`/producer/${project.id}`}
                className="px-3 py-1.5 rounded-lg border border-border text-xs hover:border-primary/50"
              >
                Producer Studio
              </Link>
            )}
          </div>
        </div>

        {/* Project Banner */}
        <div className="neon-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {project.coverImage && (
              <img
                src={project.coverImage}
                alt={project.title}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-xl object-cover border border-border shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="font-tech uppercase tracking-widest text-primary">{project.status}</span>
                {project.deadline && (
                  <span className={overdue ? 'text-destructive font-semibold inline-flex items-center gap-1' : ''}>
                    · Due {formatShortDateET(project.deadline)}
                    {overdue && <AlertTriangle className="w-3.5 h-3.5 inline" />}
                  </span>
                )}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl tracking-wide truncate">{project.title}</h1>
              <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{project.description}</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 rounded-xl bg-secondary/60 border border-border overflow-x-auto">
          {[
            { id: 'materials', label: `Materials (${materials.length})`, icon: FileText },
            { id: 'auditions', label: `Casting & Auditions (${roles.filter((r) => r.status === 'open').length} Open)`, icon: Mic },
            { id: 'cast', label: `Cast (${castRoles.length})`, icon: Users },
            { id: 'submissions', label: `Line Takes (${submissions.length})`, icon: Upload },
            ...(isManager ? [{ id: 'tracker', label: 'Tracker', icon: CheckSquare }] : []),
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === t.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          ))}
        </div>

        {/* Tab: Casting & Auditions */}
        {activeTab === 'auditions' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl tracking-wide">Open Casting Roles</h2>
                <p className="text-xs text-muted-foreground">
                  Review character breakdowns and submit your audio audition directly.
                </p>
              </div>
              {isManager && (
                <Link
                  to={`/producer/${project.id}?tab=roles`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" /> Add / Manage Roles
                </Link>
              )}
            </div>

            {roles.length === 0 ? (
              <div className="neon-card p-10 text-center space-y-3">
                <p className="text-sm text-muted-foreground">No casting roles posted on this project yet.</p>
                {isManager && (
                  <Link
                    to={`/producer/${project.id}?tab=roles`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
                  >
                    <Plus className="w-4 h-4" /> Add Casting Roles
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {roles.map((role) => {
                  const myAud = myAuditions.find((a) => a.roleId === role.id);
                  return (
                    <RoleCard
                      key={role.id}
                      role={role}
                      isOwner={isManager}
                      isSignedIn={Boolean(profile)}
                      myAudition={myAud}
                      onAudition={() => setAuditionRole(role)}
                      onSignIn={() => {}}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 1: Materials */}
        {activeTab === 'materials' && (
          <div className="space-y-4">
            {isManager && (
              <div className="neon-card p-5 space-y-3">
                <h2 className="font-tech text-xs uppercase tracking-widest text-primary">Add Script / Reference Material</h2>
                <input
                  value={matDesc}
                  onChange={(e) => setMatDesc(e.target.value)}
                  placeholder="Notes or episode context (optional)..."
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                />
                <div className="flex flex-wrap gap-2 items-center">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold cursor-pointer hover:opacity-90">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingMat ? 'Uploading...' : 'Upload Script / Guide'}
                    <input type="file" onChange={handleMaterialFile} className="sr-only" />
                  </label>
                  <span className="text-xs text-muted-foreground">or link external file:</span>
                  <input
                    value={matName}
                    onChange={(e) => setMatName(e.target.value)}
                    placeholder="Title (e.g. Ep 1 Script)"
                    className="px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                  />
                  <input
                    value={matUrl}
                    onChange={(e) => setMatUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 min-w-[180px] px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                  />
                  <button
                    onClick={handleMaterialUrlAdd}
                    className="px-3.5 py-2 rounded-lg border border-border text-xs hover:border-primary/50 hover:text-primary"
                  >
                    Add Link
                  </button>
                </div>
              </div>
            )}

            {materials.length === 0 ? (
              <div className="neon-card p-10 text-center text-sm text-muted-foreground">
                No scripts or guide tracks uploaded yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {materials.map((m) => (
                  <div key={m.id} className="neon-card p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{m.fileName}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Uploaded by {m.uploadedByName || 'Producer'} · {formatRelativeTime(m.createdAt)}
                        {m.fileSize ? ` · ${formatFileSize(m.fileSize)}` : ''}
                      </p>
                      {m.description && <p className="text-xs text-muted-foreground mt-1">{m.description}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={m.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary border border-border text-xs hover:border-primary/50 hover:text-primary"
                      >
                        <Download className="w-3.5 h-3.5" /> Open
                      </a>
                      {isManager && (
                        <button
                          onClick={() => deleteMaterial(m.id)}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Cast */}
        {activeTab === 'cast' && (
          <div className="space-y-4">
            {isManager && (
              <div className="neon-card p-5 space-y-3">
                <h2 className="font-tech text-xs uppercase tracking-widest text-primary">Assign Cast Member</h2>
                <div className="grid sm:grid-cols-3 gap-3">
                  <select
                    value={castUid}
                    onChange={(e) => setCastUid(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                  >
                    <option value="">Select Studio Member...</option>
                    {studioUsers.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} ({u.role})
                      </option>
                    ))}
                  </select>
                  <input
                    value={characterName}
                    onChange={(e) => setCharacterName(e.target.value)}
                    placeholder="Character / Role Name *"
                    className="px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                  />
                  <input
                    value={castNotes}
                    onChange={(e) => setCastNotes(e.target.value)}
                    placeholder="Direction notes (optional)"
                    className="px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                  />
                </div>
                <button
                  onClick={assignCastRole}
                  disabled={addingCast || !castUid || !characterName.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" /> Assign & Notify
                </button>
              </div>
            )}

            {castRoles.length === 0 ? (
              <div className="neon-card p-10 text-center text-sm text-muted-foreground">
                No cast members assigned to this studio project yet.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {castRoles.map((role) => (
                  <div key={role.id} className="neon-card p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm">{role.characterName}</p>
                      <Link to={`/profile/${role.memberUid}`} className="text-xs text-primary hover:underline">
                        {role.memberName}
                      </Link>
                      {role.notes && <p className="text-xs text-muted-foreground mt-1.5">{role.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${TRACKER_STATUS_STYLES[role.trackerStatus]}`}>
                        {TRACKER_LABELS[role.trackerStatus]}
                      </span>
                      {isManager && (
                        <button
                          onClick={() => deleteCastRole(role.id)}
                          className="p-1 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Submissions */}
        {activeTab === 'submissions' && (
          <div className="space-y-5">
            {embeddedForm && (
              <div className="neon-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-tech text-xs uppercase tracking-widest text-primary">
                    Project Submission Form
                  </span>
                  <a
                    href={project.googleFormUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    Open in New Tab <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <iframe
                  src={embeddedForm}
                  className="w-full h-[520px] rounded-xl border border-border bg-white"
                  title="Submission Google Form"
                />
              </div>
            )}

            <div className="neon-card p-5 space-y-3">
              <h2 className="font-tech text-xs uppercase tracking-widest text-primary">Submit Recorded Lines</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <select
                  value={subCastRoleId}
                  onChange={(e) => setSubCastRoleId(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                >
                  <option value="">General Submission (or select your role)...</option>
                  {(isManager ? castRoles : myCastRoles).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.characterName} ({r.memberName})
                    </option>
                  ))}
                </select>
                <input
                  value={subNotes}
                  onChange={(e) => setSubNotes(e.target.value)}
                  placeholder="Take notes (mic, alt takes, timestamps)..."
                  className="px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-2 items-center">
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold cursor-pointer hover:opacity-90">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingSub ? 'Uploading Audio...' : 'Upload Audio Take (.wav / .mp3)'}
                  <input type="file" accept="audio/*,.wav,.mp3,.ogg,.m4a,.zip" onChange={handleSubmissionFile} className="sr-only" />
                </label>
                <span className="text-xs text-muted-foreground">or paste external link:</span>
                <input
                  value={subFileName}
                  onChange={(e) => setSubFileName(e.target.value)}
                  placeholder="File name"
                  className="px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                />
                <input
                  value={subUrl}
                  onChange={(e) => setSubUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 min-w-[160px] px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                />
                <button
                  onClick={handleSubmissionUrl}
                  className="px-3.5 py-2 rounded-lg border border-border text-xs hover:border-primary/50 hover:text-primary"
                >
                  Submit Link
                </button>
              </div>
            </div>

            {submissions.length === 0 ? (
              <div className="neon-card p-10 text-center text-sm text-muted-foreground">
                No line submissions recorded yet.
              </div>
            ) : (
              <div className="space-y-3">
                {submissions.map((sub) => {
                  const canDel = isManager || sub.memberUid === profile.uid;
                  const isAudio = (sub.fileType || '').startsWith('audio/') || /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(sub.fileUrl);
                  return (
                    <div key={sub.id} className="neon-card p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">
                            {sub.fileName}
                            {sub.characterName && (
                              <span className="text-primary font-normal ml-2">· {sub.characterName}</span>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {sub.memberName} · {formatRelativeTime(sub.createdAt)}
                            {sub.fileSize ? ` · ${formatFileSize(sub.fileSize)}` : ''}
                          </p>
                          {sub.notes && <p className="text-xs text-muted-foreground mt-1">{sub.notes}</p>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={sub.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-xs hover:text-primary"
                          >
                            <Download className="w-3.5 h-3.5" /> File
                          </a>
                          {canDel && (
                            <button
                              onClick={() => deleteSubmission(sub.id)}
                              className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                      {isAudio && (
                        <audio controls className="w-full h-9">
                          <source src={sub.fileUrl} />
                        </audio>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Tracker (Admin / Manager) */}
        {activeTab === 'tracker' && isManager && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
              {(['awaiting', 'submitted', 'need_redos', 'mixed'] as TrackerStatus[]).map((st) => (
                <div key={st} className="neon-card p-4">
                  <p className="text-xs text-muted-foreground">{TRACKER_LABELS[st]}</p>
                  <p className="font-display text-3xl mt-1">{trackerStats[st]}</p>
                </div>
              ))}
            </div>

            {castRoles.length === 0 ? (
              <div className="neon-card p-10 text-center text-sm text-muted-foreground">
                Assign cast roles in the Cast tab to track line deliveries and audio takes here.
              </div>
            ) : (
              <div className="space-y-3">
                {castRoles.map((role) => {
                  const roleSubs = submissions.filter(
                    (s) => s.castRoleId === role.id || (s.memberUid === role.memberUid && !s.castRoleId)
                  );
                  const roleOverdue = overdue && role.trackerStatus !== 'mixed';
                  return (
                    <div key={role.id} className="neon-card p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-sm">{role.characterName}</p>
                            {roleOverdue && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-destructive font-medium">
                                <AlertTriangle className="w-3 h-3" /> Overdue
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">Actor: {role.memberName}</p>
                        </div>
                        <select
                          value={role.trackerStatus}
                          onChange={(e) => updateTrackerStatus(role, e.target.value as TrackerStatus)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${TRACKER_STATUS_STYLES[role.trackerStatus]}`}
                        >
                          <option value="awaiting">Awaiting Lines</option>
                          <option value="submitted">Submitted</option>
                          <option value="need_redos">Need Redos</option>
                          <option value="mixed">Mixed / Final</option>
                        </select>
                      </div>

                      {roleSubs.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-border">
                          {roleSubs.map((s) => (
                            <div key={s.id} className="p-2.5 rounded-lg bg-secondary/50 space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium truncate">{s.fileName}</span>
                                <a href={s.fileUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                  Download
                                </a>
                              </div>
                              <audio controls className="w-full h-8">
                                <source src={s.fileUrl} />
                              </audio>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {auditionRole && profile && (
        <AuditionModal
          role={auditionRole}
          project={project}
          profile={profile}
          onClose={() => setAuditionRole(null)}
          onSubmitted={loadAll}
        />
      )}
    </div>
  );
}
