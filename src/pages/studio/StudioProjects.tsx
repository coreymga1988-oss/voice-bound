import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderKanban,
  Plus,
  Calendar,
  AlertTriangle,
  Edit2,
  Trash2,
  X,
  Upload,
  Loader2,
  ArrowUpRight,
} from 'lucide-react';
import {
  addDoc,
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
} from '@/src/lib/db';
import { toast } from 'sonner';
import { useAuth } from '@/src/lib/AuthContext';
import { formatShortDateET, isDeadlinePast } from '@/src/lib/dateUtils';
import { uploadFile } from '@/src/lib/upload';
import { clampStr } from '@/src/lib/validation';
import DeleteProjectDialog from '@/src/components/projects/DeleteProjectDialog';
import type { Project, ProjectStatus } from '@/src/types/models';

const STUDIO_STATUS_LABELS: Record<string, string> = {
  active: 'Active',
  open: 'Open',
  in_progress: 'In Progress',
  on_hold: 'On Hold',
  completed: 'Completed',
  closed: 'Closed',
};

export default function StudioProjects() {
  const { profile, isAdmin } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'studio' | 'all'>('studio');

  // Create/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [deadline, setDeadline] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [googleFormUrl, setGoogleFormUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<{ id: string; title: string } | null>(null);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'projects'), orderBy('createdAt', 'desc'), limit(80)));
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Project, 'id'>) }));
      setProjects(list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'projects');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setStatus('active');
    setDeadline('');
    setCoverImage('');
    setGoogleFormUrl('');
    setModalOpen(true);
  };

  const openEdit = (proj: Project) => {
    setEditing(proj);
    setTitle(proj.title);
    setDescription(proj.description);
    setStatus(proj.status);
    setDeadline(proj.deadline || '');
    setCoverImage(proj.coverImage || '');
    setGoogleFormUrl(proj.googleFormUrl || '');
    setModalOpen(true);
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const res = await uploadFile(file);
      setCoverImage(res.file_url);
      toast.success('Cover image uploaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSave = async () => {
    if (!profile || !title.trim()) {
      toast.error('Enter a project title');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(db, 'projects', editing.id), {
          title: clampStr(title, 140),
          description: clampStr(description || title, 6000),
          shortDescription: clampStr(description || title, 280),
          status,
          deadline: clampStr(deadline, 64),
          coverImage: clampStr(coverImage, 500),
          googleFormUrl: clampStr(googleFormUrl, 500),
          inStudio: true,
          updatedAt: serverTimestamp(),
        });
        toast.success('Studio project updated');
      } else {
        await addDoc(collection(db, 'projects'), {
          title: clampStr(title, 140),
          description: clampStr(description || 'Voice Studio Production', 6000),
          shortDescription: clampStr(description || 'Voice Studio Production', 280),
          coverImage: clampStr(coverImage, 500),
          projectType: 'animation',
          isOriginal: true,
          paymentType: 'unpaid',
          budgetRange: '',
          deadline: clampStr(deadline, 64),
          status,
          isFeatured: false,
          inStudio: true,
          tags: ['Voice Studio'],
          discordLink: '',
          googleFormUrl: clampStr(googleFormUrl, 500),
          ownerUid: profile.uid,
          ownerName: clampStr(profile.displayName, 100),
          rolesCount: 0,
          submissionsCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        toast.success('Studio project created');
      }
      setModalOpen(false);
      await loadProjects();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'projects');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (proj: Project) => {
    setProjectToDelete({ id: proj.id, title: proj.title });
  };

  const displayed =
    filter === 'studio'
      ? projects.filter((p) => p.inStudio || p.ownerUid === profile?.uid)
      : projects;

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="eyebrow">Production Roster</span>
            <h1 className="font-display text-4xl tracking-wide mt-1">Studio Projects</h1>
          </div>
          <div className="flex items-center gap-3">
            {isAdmin && (
              <>
                <div className="flex rounded-lg border border-border bg-secondary/50 p-0.5 text-xs">
                  <button
                    onClick={() => setFilter('studio')}
                    className={`px-3 py-1.5 rounded-md ${filter === 'studio' ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground'}`}
                  >
                    Studio Roster
                  </button>
                  <button
                    onClick={() => setFilter('all')}
                    className={`px-3 py-1.5 rounded-md ${filter === 'all' ? 'bg-primary text-primary-foreground font-semibold' : 'text-muted-foreground'}`}
                  >
                    All Projects
                  </button>
                </div>
                <button
                  onClick={openCreate}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-wider hover:opacity-90"
                >
                  <Plus className="w-4 h-4" /> New Project
                </button>
              </>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : displayed.length === 0 ? (
          <div className="neon-card p-12 text-center space-y-2">
            <FolderKanban className="w-10 h-10 text-muted-foreground/30 mx-auto" />
            <p className="font-display text-2xl">No Studio Projects</p>
            <p className="text-sm text-muted-foreground">Projects assigned to Voice Studio appear here.</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayed.map((proj) => {
              const overdue = proj.status !== 'completed' && proj.status !== 'closed' && isDeadlinePast(proj.deadline);
              const canEdit = isAdmin || proj.ownerUid === profile?.uid;
              return (
                <div key={proj.id} className="neon-card overflow-hidden flex flex-col">
                  <Link to={`/studio/projects/${proj.id}`} className="block aspect-video bg-secondary overflow-hidden relative">
                    {proj.coverImage ? (
                      <img
                        src={proj.coverImage}
                        alt={proj.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/15 to-secondary">
                        <FolderKanban className="w-10 h-10 text-primary/40" />
                      </div>
                    )}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5 text-[11px] bg-black/75 backdrop-blur-sm px-2.5 py-1 rounded-md text-foreground">
                      <span className="font-tech uppercase tracking-wider text-primary">
                        {STUDIO_STATUS_LABELS[proj.status] || proj.status}
                      </span>
                      {overdue && (
                        <span className="inline-flex items-center gap-1 text-destructive font-semibold">
                          · <AlertTriangle className="w-3 h-3" /> Overdue
                        </span>
                      )}
                    </div>
                  </Link>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <Link to={`/studio/projects/${proj.id}`} className="font-display text-2xl tracking-wide hover:text-primary transition-colors">
                        {proj.title}
                      </Link>
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                        {proj.shortDescription || proj.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-border flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        {proj.deadline ? (
                          <span className={overdue ? 'text-destructive font-medium inline-flex items-center gap-1' : 'inline-flex items-center gap-1'}>
                            <Calendar className="w-3.5 h-3.5" /> {formatShortDateET(proj.deadline)}
                          </span>
                        ) : (
                          <span>No deadline</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {canEdit && (
                          <>
                            <button onClick={() => openEdit(proj)} className="p-1 hover:text-primary" title="Edit">
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={() => handleDelete(proj)} className="p-1 hover:text-destructive" title="Delete">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <Link
                          to={`/studio/projects/${proj.id}`}
                          className="inline-flex items-center gap-1 text-primary font-medium hover:underline"
                        >
                          Open <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="font-display text-2xl tracking-wide">
                {editing ? 'Edit Studio Project' : 'New Studio Project'}
              </h2>
              <button onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Project Title *</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Astral Breach: Season 1 Dub"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm"
                />
              </div>

              <div>
                <label className="text-xs text-muted-foreground block mb-1">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Production notes, recording specs, microphone targets..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-sm"
                  >
                    <option value="active">Active</option>
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="on_hold">On Hold</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Deadline</label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-muted-foreground block mb-1">Cover Image URL or Upload</label>
                <div className="flex gap-2">
                  <input
                    value={coverImage}
                    onChange={(e) => setCoverImage(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                  />
                  <label className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-border text-xs cursor-pointer hover:border-primary/50">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingCover ? '...' : 'Upload'}
                    <input type="file" accept="image/*" onChange={handleCoverUpload} className="sr-only" />
                  </label>
                </div>
              </div>

              <div>
                <label className="text-xs text-muted-foreground block mb-1">Embedded Google Form URL (Optional)</label>
                <input
                  value={googleFormUrl}
                  onChange={(e) => setGoogleFormUrl(e.target.value)}
                  placeholder="https://docs.google.com/forms/d/e/.../viewform"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-border text-xs">
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !title.trim()}
                className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-40"
              >
                {saving ? 'Saving...' : editing ? 'Save Project' : 'Create Project'}
              </button>
            </div>
          </div>
        </div>
      )}

      <DeleteProjectDialog
        project={projectToDelete}
        onClose={() => setProjectToDelete(null)}
        onDeleted={(deletedId) => setProjects((prev) => prev.filter((p) => p.id !== deletedId))}
      />
    </div>
  );
}
