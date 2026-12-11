import { useEffect, useState } from 'react';
import { X, Upload, Mic, Loader2, Link2, Trash2 } from 'lucide-react';
import { collection, db, doc, handleFirestoreError, increment, OperationType, serverTimestamp, writeBatch } from '@/src/lib/db';
import { toast } from 'sonner';
import { uploadFile, formatFileSize } from '@/src/lib/upload';
import { clampStr, isValidHttpUrl } from '@/src/lib/validation';
import { createNotification } from '@/src/lib/notifyUtils';
import type { Project, PublicProfile, Role } from '@/src/types/models';

export default function AuditionModal({
  role,
  project,
  profile,
  onClose,
  onSubmitted,
}: {
  role: Role;
  project: Project;
  profile: PublicProfile;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [audioLink, setAudioLink] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [note, setNote] = useState('');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!audioFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(audioFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [audioFile]);

  const handleFileChange = (file: File | null) => {
    if (!file) {
      setAudioFile(null);
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      toast.error('Audio file exceeds the 50 MB upload limit.');
      return;
    }
    setAudioFile(file);
  };

  const handleSubmit = async () => {
    if (!audioFile && !audioLink.trim()) {
      toast.error('Upload an audio file or paste a direct audio link.');
      return;
    }
    if (!audioFile && audioLink.trim() && !isValidHttpUrl(audioLink.trim())) {
      toast.error('Please enter a valid audio URL (starting with http:// or https://).');
      return;
    }
    if (videoUrl.trim() && !isValidHttpUrl(videoUrl.trim())) {
      toast.error('Please enter a valid video URL.');
      return;
    }

    setUploading(true);
    try {
      let finalAudioUrl = audioLink.trim();
      if (audioFile) {
        const uploaded = await uploadFile(audioFile);
        finalAudioUrl = uploaded.file_url;
      }

      const batch = writeBatch(db);
      const auditionRef = doc(collection(db, 'auditions'));

      batch.set(auditionRef, {
        projectId: project.id,
        projectTitle: clampStr(project.title, 140),
        roleId: role.id,
        roleName: clampStr(role.name, 100),
        projectOwnerUid: project.ownerUid,
        audioUrl: clampStr(finalAudioUrl, 600),
        videoUrl: clampStr(videoUrl, 600),
        note: clampStr(note, 2000),
        status: 'pending',
        directorRating: 0,
        directorNotes: '',
        applicantUid: profile.uid,
        applicantName: clampStr(profile.displayName || 'Creator', 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'projects', project.id), {
        submissionsCount: increment(1),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'projects', project.id, 'roles', role.id), {
        submissionsCount: increment(1),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'public_profiles', profile.uid), {
        submissionsCount: increment(1),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'auditions');
      }

      if (project.ownerUid !== profile.uid) {
        await createNotification({
          recipientUid: project.ownerUid,
          senderUid: profile.uid,
          type: 'project_update',
          title: `New audition for ${role.name}`,
          body: `${profile.displayName} submitted an audition on ${project.title}.`,
          link: `/producer/${project.id}`,
        });
      }

      toast.success('Audition submitted!');
      onSubmitted();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit audition.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="neon-card w-full max-w-lg p-6 space-y-5 max-h-[90vh] overflow-y-auto bg-card">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-tech text-[0.65rem] uppercase tracking-[0.2em] text-primary">Submit Audition</p>
            <h3 className="font-display text-2xl tracking-wide mt-0.5">{role.name}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {role.auditionLines && (
          <div className="bg-secondary/70 border border-border rounded-lg p-3.5">
            <p className="font-tech text-[0.62rem] uppercase tracking-[0.2em] text-primary mb-1.5">Audition Lines</p>
            <p className="text-sm whitespace-pre-wrap leading-relaxed">{role.auditionLines}</p>
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-muted-foreground">Upload Audio Recording *</label>
            {audioFile && (
              <button
                type="button"
                onClick={() => handleFileChange(null)}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove file
              </button>
            )}
          </div>
          <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-border rounded-xl cursor-pointer hover:border-primary/60 transition-colors">
            {audioFile ? (
              <div className="text-center">
                <Mic className="w-8 h-8 text-primary mx-auto mb-2" />
                <p className="text-sm font-medium text-foreground">{audioFile.name}</p>
                <p className="text-xs text-muted-foreground mt-1">{formatFileSize(audioFile.size)}</p>
              </div>
            ) : (
              <div className="text-center">
                <Upload className="w-7 h-7 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-foreground">Click to select audio file</p>
                <p className="text-xs text-muted-foreground mt-1">MP3, WAV, OGG, M4A, WEBM (max 50 MB)</p>
              </div>
            )}
            <input
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.webm"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
            />
          </label>
          {previewUrl && (
            <audio controls src={previewUrl} className="w-full h-9" />
          )}
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
            <Link2 className="w-3.5 h-3.5" /> Or paste Audio URL
          </label>
          <input
            value={audioLink}
            onChange={(e) => setAudioLink(e.target.value)}
            placeholder="https://..."
            disabled={Boolean(audioFile)}
            className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground block mb-1.5">Optional Video / Demo Link</label>
          <input
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="https://..."
            className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground block mb-1.5">Note to Director</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Microphone setup, interpretation notes, or availability..."
            className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary resize-none"
          />
        </div>

        <div className="flex gap-3 pt-1">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-lg border border-border text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={uploading}
            className="flex-1 py-2.5 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-wider hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
            {uploading ? 'Submitting...' : 'Submit Audition'}
          </button>
        </div>
      </div>
    </div>
  );
}
