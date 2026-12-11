import { useState, useEffect, useCallback } from 'react';
import {
  Megaphone,
  Plus,
  Edit2,
  Trash2,
  ArrowLeft,
  Send,
  Upload,
  Youtube,
  Loader2,
  Check,
  X,
  MessageCircle,
  Bold,
  Italic,
  List,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import { formatDateET, formatRelativeTime } from '@/src/lib/dateUtils';
import { getYouTubeEmbedUrl, renderMessageRichText } from '@/src/lib/textUtils';
import { createNotification } from '@/src/lib/notifyUtils';
import { uploadFile } from '@/src/lib/upload';
import { clampStr } from '@/src/lib/validation';
import type { Announcement, AnnouncementComment } from '@/src/types/models';

export default function StudioAnnouncements() {
  const { profile, isAdmin } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Announcement | null>(null);
  const [comments, setComments] = useState<AnnouncementComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [published, setPublished] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(40))
      );
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) }))
        .filter((a) => isAdmin || a.published);
      setAnnouncements(list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'announcements');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  const loadComments = async (annId: string) => {
    try {
      const snap = await getDocs(
        query(collection(db, 'announcements', annId, 'comments'), orderBy('createdAt', 'asc'), limit(100))
      );
      setComments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementComment, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `announcements/${annId}/comments`);
    }
  };

  const openDetail = (ann: Announcement) => {
    setSelected(ann);
    loadComments(ann.id);
  };

  const openCreateModal = () => {
    setEditingAnnouncement(null);
    setTitle('');
    setContent('');
    setCoverImageUrl('');
    setYoutubeUrl('');
    setPublished(true);
    setModalOpen(true);
  };

  const openEditModal = (ann: Announcement) => {
    setEditingAnnouncement(ann);
    setTitle(ann.title);
    setContent(ann.content || '');
    setCoverImageUrl(ann.coverImageUrl || '');
    setYoutubeUrl(ann.youtubeUrl || '');
    setPublished(ann.published);
    setModalOpen(true);
  };

  const wrapSelection = (prefix: string, suffix = '') => {
    setContent((prev) => `${prev}${prev && !prev.endsWith('\n') ? '\n' : ''}${prefix}text${suffix}`);
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const res = await uploadFile(file);
      setCoverImageUrl(res.file_url);
      toast.success('Cover image uploaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSaveAnnouncement = async () => {
    if (!profile || !title.trim()) {
      toast.error('Enter an announcement title');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: clampStr(title, 180),
        content: clampStr(content, 20000),
        coverImageUrl: clampStr(coverImageUrl, 500),
        youtubeUrl: clampStr(youtubeUrl, 400),
        published,
        updatedAt: serverTimestamp(),
      };
      if (editingAnnouncement) {
        await updateDoc(doc(db, 'announcements', editingAnnouncement.id), payload);
        toast.success('Announcement updated');
        if (selected?.id === editingAnnouncement.id) {
          setSelected({ ...selected, ...payload });
        }
      } else {
        const ref = await addDoc(collection(db, 'announcements'), {
          ...payload,
          authorUid: profile.uid,
          authorName: clampStr(profile.displayName, 100),
          createdAt: serverTimestamp(),
        });
        if (published) {
          // Notify active studio members
          const membersSnap = await getDocs(
            query(collection(db, 'public_profiles'), where('role', 'in', ['member', 'admin']), limit(50))
          );
          await Promise.all(
            membersSnap.docs
              .filter((d) => d.id !== profile.uid)
              .map((d) =>
                createNotification({
                  recipientUid: d.id,
                  senderUid: profile.uid,
                  type: 'announcement',
                  title: `New Studio Announcement: ${payload.title}`,
                  body: payload.content.slice(0, 140) || 'Open Voice Studio to view the update.',
                  link: '/studio',
                })
              )
          );
        }
        toast.success('Announcement published');
        if (ref.id) {
          await loadAnnouncements();
        }
      }
      setModalOpen(false);
      await loadAnnouncements();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'announcements');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'announcements', id));
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      if (selected?.id === id) setSelected(null);
      toast.success('Announcement deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
    }
  };

  const handleAddComment = async () => {
    if (!profile || !selected || !commentText.trim()) return;
    try {
      await addDoc(collection(db, 'announcements', selected.id, 'comments'), {
        announcementId: selected.id,
        authorUid: profile.uid,
        authorName: clampStr(profile.displayName, 100),
        content: clampStr(commentText, 2000),
        edited: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCommentText('');
      await loadComments(selected.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `announcements/${selected.id}/comments`);
    }
  };

  const handleUpdateComment = async (cId: string) => {
    if (!selected || !editingCommentText.trim()) return;
    try {
      await updateDoc(doc(db, 'announcements', selected.id, 'comments', cId), {
        content: clampStr(editingCommentText, 2000),
        edited: true,
        updatedAt: serverTimestamp(),
      });
      setEditingCommentId(null);
      await loadComments(selected.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `announcements/${selected.id}/comments/${cId}`);
    }
  };

  const handleDeleteComment = async (cId: string) => {
    if (!selected) return;
    try {
      await deleteDoc(doc(db, 'announcements', selected.id, 'comments', cId));
      setComments((prev) => prev.filter((c) => c.id !== cId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `announcements/${selected.id}/comments/${cId}`);
    }
  };

  if (selected) {
    const embedUrl = getYouTubeEmbedUrl(selected.youtubeUrl);
    return (
      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setSelected(null)}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Announcements
            </button>
            {isAdmin && (
              <div className="flex gap-2">
                <button
                  onClick={() => openEditModal(selected)}
                  className="px-3 py-1.5 rounded-lg border border-border text-xs hover:border-primary/50 flex items-center gap-1"
                >
                  <Edit2 className="w-3.5 h-3.5" /> Edit
                </button>
                <button
                  onClick={() => handleDeleteAnnouncement(selected.id)}
                  className="px-3 py-1.5 rounded-lg border border-destructive/40 text-xs text-destructive hover:bg-destructive/10 flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            )}
          </div>

          <article className="neon-card overflow-hidden">
            {selected.coverImageUrl && (
              <img
                src={selected.coverImageUrl}
                alt={selected.title}
                referrerPolicy="no-referrer"
                className="w-full h-60 object-cover border-b border-border"
              />
            )}
            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-tech uppercase tracking-widest text-primary">Announcement</span>
                <span>·</span>
                <span>By {selected.authorName}</span>
                <span>·</span>
                <span>{formatDateET(selected.createdAt)}</span>
                {!selected.published && <span className="text-amber-300">· Draft</span>}
              </div>
              <h1 className="font-display text-4xl tracking-wide">{selected.title}</h1>
              {embedUrl && (
                <div className="aspect-video rounded-xl overflow-hidden border border-border">
                  <iframe
                    src={embedUrl}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    title={selected.title}
                  />
                </div>
              )}
              <div className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                {renderMessageRichText(selected.content || '')}
              </div>
            </div>
          </article>

          {/* Nested Comments */}
          <section className="neon-card p-6 space-y-4">
            <h2 className="font-display text-2xl tracking-wide flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-primary" /> Comments ({comments.length})
            </h2>

            <div className="flex gap-2">
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddComment()}
                placeholder="Write a comment..."
                className="flex-1 px-3.5 py-2 rounded-lg bg-secondary border border-border text-sm"
              />
              <button
                onClick={handleAddComment}
                disabled={!commentText.trim()}
                className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-40"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 pt-2">
              {comments.length === 0 ? (
                <p className="text-xs text-muted-foreground">No comments yet. Start the thread above.</p>
              ) : (
                comments.map((c) => {
                  const canModify = isAdmin || c.authorUid === profile?.uid;
                  return (
                    <div key={c.id} className="p-3.5 rounded-xl bg-secondary/50 border border-border space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-semibold text-foreground">{c.authorName}</span>
                          <span className="text-muted-foreground ml-2">{formatRelativeTime(c.createdAt)}</span>
                          {c.edited && <span className="italic text-muted-foreground ml-1.5">(edited)</span>}
                        </div>
                        {canModify && (
                          <div className="flex gap-1">
                            <button
                              onClick={() => {
                                setEditingCommentId(c.id);
                                setEditingCommentText(c.content);
                              }}
                              className="p-1 text-muted-foreground hover:text-foreground"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteComment(c.id)}
                              className="p-1 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                      {editingCommentId === c.id ? (
                        <div className="flex gap-2">
                          <input
                            value={editingCommentText}
                            onChange={(e) => setEditingCommentText(e.target.value)}
                            className="flex-1 px-3 py-1.5 rounded-lg bg-background border border-border text-xs"
                          />
                          <button
                            onClick={() => handleUpdateComment(c.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setEditingCommentId(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-secondary text-muted-foreground"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm text-foreground/90 whitespace-pre-wrap">{renderMessageRichText(c.content)}</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="eyebrow">Voice Studio Feed</span>
            <h1 className="font-display text-4xl tracking-wide mt-1">Announcements</h1>
          </div>
          {isAdmin && (
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-wider hover:opacity-90"
            >
              <Plus className="w-4 h-4" /> New Announcement
            </button>
          )}
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : announcements.length === 0 ? (
          <div className="neon-card p-12 text-center space-y-2">
            <Megaphone className="w-10 h-10 text-muted-foreground/30 mx-auto" />
            <p className="font-display text-2xl">No Announcements Yet</p>
            <p className="text-sm text-muted-foreground">Studio dispatches and call sheets will appear here.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {announcements.map((ann) => (
              <div
                key={ann.id}
                onClick={() => openDetail(ann)}
                className="neon-card overflow-hidden cursor-pointer flex flex-col sm:flex-row"
              >
                {ann.coverImageUrl && (
                  <img
                    src={ann.coverImageUrl}
                    alt={ann.title}
                    referrerPolicy="no-referrer"
                    className="sm:w-52 h-44 sm:h-auto object-cover shrink-0 bg-secondary"
                  />
                )}
                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground mb-1">
                      <span>
                        {ann.authorName} · {formatDateET(ann.createdAt)}
                        {!ann.published && ' · Draft'}
                      </span>
                      {isAdmin && (
                        <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                          <button onClick={() => openEditModal(ann)} className="p-1 hover:text-primary">
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => handleDeleteAnnouncement(ann.id)} className="p-1 hover:text-destructive">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                    <h2 className="font-display text-2xl tracking-wide hover:text-primary transition-colors">
                      {ann.title}
                    </h2>
                    {ann.content && (
                      <p className="text-sm text-muted-foreground line-clamp-2 mt-1">{ann.content}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-primary font-medium">
                    <span>Read & Comment →</span>
                    {ann.youtubeUrl && (
                      <span className="inline-flex items-center gap-1 text-red-400">
                        <Youtube className="w-3.5 h-3.5" /> Video Attached
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="font-display text-2xl tracking-wide">
                {editingAnnouncement ? 'Edit Announcement' : 'New Announcement'}
              </h2>
              <button onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Title *</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Episode 3 Recording Window Open"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-muted-foreground">Body Copy</label>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => wrapSelection('**', '**')} className="p-1 rounded hover:bg-secondary text-muted-foreground" title="Bold">
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => wrapSelection('_', '_')} className="p-1 rounded hover:bg-secondary text-muted-foreground" title="Italic">
                      <Italic className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => wrapSelection('• ')} className="p-1 rounded hover:bg-secondary text-muted-foreground" title="List item">
                      <List className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={6}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Share call sheets, recording notes, links, or session reminders..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-secondary border border-border text-sm"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Cover Image URL or Upload</label>
                  <div className="flex gap-2">
                    <input
                      value={coverImageUrl}
                      onChange={(e) => setCoverImageUrl(e.target.value)}
                      placeholder="https://..."
                      className="flex-1 px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                    />
                    <label className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-border text-xs cursor-pointer hover:border-primary/50">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingCover ? '...' : 'File'}
                      <input type="file" accept="image/*" onChange={handleUploadCover} className="sr-only" />
                    </label>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">YouTube Video Embed URL (Optional)</label>
                  <input
                    value={youtubeUrl}
                    onChange={(e) => setYoutubeUrl(e.target.value)}
                    placeholder="https://youtu.be/..."
                    className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-xs"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="accent-[#2bdc70]"
                />
                Publish immediately & notify studio members
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-border text-xs">
                Cancel
              </button>
              <button
                onClick={handleSaveAnnouncement}
                disabled={saving || !title.trim()}
                className="px-5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-40"
              >
                {saving ? 'Saving...' : editingAnnouncement ? 'Save Changes' : 'Publish Announcement'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
