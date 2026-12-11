import { useState, useEffect } from 'react';
import { Youtube, Edit2, Check, X } from 'lucide-react';
import { doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import { getYouTubeEmbedUrl } from '@/src/lib/textUtils';
import { clampStr } from '@/src/lib/validation';
import type { Premiere } from '@/src/types/models';

export default function StudioPremiere() {
  const { profile, isAdmin } = useAuth();
  const [premiere, setPremiere] = useState<Premiere | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftUrl, setDraftUrl] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'premieres', 'main'),
      (snap) => {
        if (snap.exists()) {
          setPremiere({ id: snap.id, ...(snap.data() as Omit<Premiere, 'id'>) });
        } else {
          setPremiere(null);
        }
      },
      () => {}
    );
    return unsub;
  }, []);

  const openEdit = () => {
    setDraftTitle(premiere?.title || 'Studio Premiere Screening');
    setDraftUrl(premiere?.youtubeUrl || '');
    setDraftDesc(premiere?.description || '');
    setEditing(true);
  };

  const handleSave = async () => {
    if (!profile || !draftUrl.trim()) {
      toast.error('Enter a valid YouTube URL');
      return;
    }
    setSaving(true);
    try {
      if (premiere) {
        await updateDoc(doc(db, 'premieres', 'main'), {
          title: clampStr(draftTitle || 'Project Premiere', 180),
          youtubeUrl: clampStr(draftUrl, 400),
          description: clampStr(draftDesc, 1000),
          updatedByUid: profile.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'premieres', 'main'), {
          title: clampStr(draftTitle || 'Project Premiere', 180),
          youtubeUrl: clampStr(draftUrl, 400),
          description: clampStr(draftDesc, 1000),
          updatedByUid: profile.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setEditing(false);
      toast.success('Premiere settings saved');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'premieres/main');
    } finally {
      setSaving(false);
    }
  };

  const embedUrl = getYouTubeEmbedUrl(premiere?.youtubeUrl);

  return (
    <div className="flex-1 overflow-hidden flex flex-col">
      <div className="border-b border-border px-6 py-4 shrink-0 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-500/15 text-red-400 flex items-center justify-center">
            <Youtube className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-3xl tracking-wide">{premiere?.title || 'Project Premiere'}</h1>
            <p className="text-xs text-muted-foreground">
              {premiere?.description || 'Watch live Voice Studio screening & episode premieres together.'}
            </p>
          </div>
        </div>
        {isAdmin && !editing && (
          <button
            onClick={openEdit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border text-xs font-medium hover:border-primary/50 hover:text-primary"
          >
            <Edit2 className="w-3.5 h-3.5" /> Edit Premiere
          </button>
        )}
      </div>

      {isAdmin && editing && (
        <div className="mx-6 mt-4 p-4 neon-card space-y-3 shrink-0">
          <p className="font-tech text-[0.65rem] uppercase tracking-widest text-primary">Premiere Settings</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder="Premiere Title"
              className="px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
            />
            <input
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              placeholder="YouTube URL (https://youtu.be/... or watch?v=...)"
              className="px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
            />
          </div>
          <input
            value={draftDesc}
            onChange={(e) => setDraftDesc(e.target.value)}
            placeholder="Optional screening notes..."
            className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setEditing(false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={!draftUrl.trim() || saving}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-40"
            >
              <Check className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-hidden p-6">
        {embedUrl ? (
          <iframe
            src={embedUrl}
            className="w-full h-full rounded-2xl border border-border bg-black"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            title={premiere?.title || 'Premiere'}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center rounded-2xl border-2 border-dashed border-border text-center p-8">
            <div className="space-y-2">
              <Youtube className="w-12 h-12 mx-auto text-muted-foreground/25" />
              <p className="font-display text-2xl tracking-wide">No Premiere Scheduled</p>
              {isAdmin && (
                <p className="text-xs text-muted-foreground">Click “Edit Premiere” above to embed a YouTube premiere.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
