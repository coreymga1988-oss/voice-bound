import { useState } from 'react';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { db, deleteDoc, doc, handleFirestoreError, OperationType } from '@/src/lib/db';

export default function DeleteProjectDialog({
  project,
  onClose,
  onDeleted,
}: {
  project: { id: string; title: string } | null;
  onClose: () => void;
  onDeleted: (projectId: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);

  if (!project) return null;

  const handleDelete = async () => {
    setDeleting(true);
    try {
      try {
        await deleteDoc(doc(db, 'projects', project.id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `projects/${project.id}`);
      }
      toast.success(`"${project.title}" has been deleted.`);
      onDeleted(project.id);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete production.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => !deleting && onClose()}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-destructive/40 bg-card p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-destructive/15 text-destructive flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl tracking-wide text-foreground">Delete Production</h2>
              <p className="text-xs text-muted-foreground">This action cannot be undone</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground disabled:opacity-40"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-muted-foreground leading-relaxed">
          Are you sure you want to permanently delete{' '}
          <span className="font-semibold text-foreground">{project.title}</span>? All associated casting roles,
          submitted auditions, episodes, cast assignments, and studio materials for this production will also be
          removed.
        </p>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="px-4 py-2 rounded-lg border border-border text-xs font-medium hover:bg-secondary disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-destructive text-destructive-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-40"
          >
            {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            {deleting ? 'Deleting...' : 'Delete Production'}
          </button>
        </div>
      </div>
    </div>
  );
}
