import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, Users, Mic, ExternalLink, Loader2, Clapperboard, Radio, Plus, Trash2 } from 'lucide-react';
import { collection, db, doc, getDoc, getDocs, handleFirestoreError, limit, OperationType, query, where } from '@/src/lib/db';
import { useAuth } from '@/src/lib/AuthContext';
import { formatRelativeTime, formatShortDateET, toJsDate } from '@/src/lib/dateUtils';
import RoleCard from '@/src/components/projects/RoleCard';
import AuditionModal from '@/src/components/projects/AuditionModal';
import DeleteProjectDialog from '@/src/components/projects/DeleteProjectDialog';
import type { Audition, Project, Role } from '@/src/types/models';

export default function ProjectDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, profile, isAdmin, openAuthModal } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [myAuditions, setMyAuditions] = useState<Audition[]>([]);
  const [loading, setLoading] = useState(true);
  const [auditionRole, setAuditionRole] = useState<Role | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [projSnap, rolesSnap, myAudsSnap] = await Promise.all([
        getDoc(doc(db, 'projects', id)),
        getDocs(query(collection(db, 'projects', id, 'roles'), limit(50))),
        profile?.uid
          ? getDocs(
              query(
                collection(db, 'auditions'),
                where('projectId', '==', id),
                where('applicantUid', '==', profile.uid),
                limit(50)
              )
            ).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (projSnap.exists()) {
        setProject({ id: projSnap.id, ...(projSnap.data() as Omit<Project, 'id'>) });
      } else {
        setProject(null);
      }
      setRoles(rolesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Role, 'id'>) })));
      if (myAudsSnap) {
        setMyAuditions(myAudsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Audition, 'id'>) })));
      } else {
        setMyAuditions([]);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `projects/${id}`);
    } finally {
      setLoading(false);
    }
  }, [id, profile?.uid]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl">Project Not Found</h1>
        <Link to="/projects" className="text-primary hover:underline text-sm inline-block">
          Back to casting calls
        </Link>
      </div>
    );
  }

  const isOwner = Boolean(profile?.uid && profile.uid === project.ownerUid) || isAdmin;
  const deadlineDate = toJsDate(project.deadline);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <Link
        to="/projects"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-6 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Back to casting calls
      </Link>

      <div className="relative rounded-2xl overflow-hidden h-56 sm:h-72 border border-border bg-gradient-to-br from-primary/20 via-card to-background mb-8">
        {project.coverImage && (
          <img
            src={project.coverImage}
            alt={project.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 font-tech text-[0.65rem] uppercase tracking-[0.18em] text-primary mb-2">
              <span>{project.paymentType}</span>
              <span aria-hidden="true">·</span>
              <span>{project.isOriginal === false ? 'Fan Project' : 'Original'}</span>
              <span aria-hidden="true">·</span>
              <span>{(project.projectType || 'other').replace(/_/g, ' ')}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-5xl tracking-wide text-foreground">
              {project.title}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Directed by{' '}
              <Link to={`/profile/${project.ownerUid}`} className="text-foreground hover:text-primary underline-offset-2 hover:underline">
                {project.ownerName}
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isOwner && (
              <Link
                to={`/producer/${project.id}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-wider hover:opacity-90 whitespace-nowrap"
              >
                <Clapperboard className="w-4 h-4" /> Producer Studio
              </Link>
            )}
            {project.inStudio && isAuthenticated && (
              <Link
                to={`/studio/projects/${project.id}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-primary/40 bg-card/80 text-primary font-tech text-xs uppercase tracking-wider hover:bg-primary/10 whitespace-nowrap"
              >
                <Radio className="w-4 h-4" /> Voice Studio
              </Link>
            )}
            {isOwner && (
              <button
                type="button"
                onClick={() => setDeleteDialogOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-destructive/50 bg-card/80 text-destructive font-tech text-xs uppercase tracking-wider hover:bg-destructive/15 whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <div className="neon-card p-6">
            <h2 className="font-display text-2xl tracking-wide mb-3">About This Production</h2>
            <p className="text-sm sm:text-base text-muted-foreground whitespace-pre-wrap leading-relaxed">
              {project.description}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 className="font-display text-2xl tracking-wide tabular-nums">
                Casting Roles ({roles.filter((r) => r.status === 'open').length} Open)
              </h2>
              {isOwner && (
                <Link
                  to={`/producer/${project.id}?tab=roles`}
                  className="inline-flex items-center gap-1.5 text-xs font-tech uppercase tracking-wider text-primary hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Manage Roles
                </Link>
              )}
            </div>
            {roles.length === 0 ? (
              <div className="neon-card p-6 space-y-3 text-sm text-muted-foreground">
                <p>No casting roles posted yet.</p>
                {isOwner && (
                  <Link
                    to={`/producer/${project.id}?tab=roles`}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-wider"
                  >
                    <Plus className="w-4 h-4" /> Add Casting Roles
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {roles.map((role) => {
                  const myAudition = myAuditions.find((a) => a.roleId === role.id);
                  return (
                    <RoleCard
                      key={role.id}
                      role={role}
                      isOwner={isOwner}
                      isSignedIn={isAuthenticated}
                      myAudition={myAudition}
                      onAudition={() => setAuditionRole(role)}
                      onSignIn={openAuthModal}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-4">
          <div className="neon-card p-5 space-y-4">
            <h3 className="font-tech text-[0.68rem] uppercase tracking-[0.2em] text-primary">
              Production Details
            </h3>
            <div className="space-y-3 text-sm tabular-nums">
              {deadlineDate && (
                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium">Audition Deadline</p>
                    <p className="text-muted-foreground text-xs">
                      {formatShortDateET(deadlineDate)} · {formatRelativeTime(deadlineDate)}
                    </p>
                  </div>
                </div>
              )}
              <div className="flex items-start gap-3">
                <Users className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium">{roles.length} Total Roles</p>
                  <p className="text-muted-foreground text-xs">
                    {roles.filter((r) => r.status === 'open').length} open for auditions
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mic className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium">{project.submissionsCount || 0} Auditions Received</p>
                </div>
              </div>
            </div>

            {project.budgetRange && (
              <div className="pt-3 border-t border-border">
                <p className="text-xs font-medium text-muted-foreground">Budget / Rate</p>
                <p className="text-sm text-foreground mt-0.5">{project.budgetRange}</p>
              </div>
            )}

            {project.discordLink && (
              <a
                href={project.discordLink}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-sm text-primary hover:underline pt-3 border-t border-border"
              >
                <ExternalLink className="w-4 h-4" /> Join Production Discord
              </a>
            )}
          </div>

          {(project.tags || []).length > 0 && (
            <div className="neon-card p-5">
              <h3 className="font-tech text-[0.68rem] uppercase tracking-[0.2em] text-primary mb-2">Tags</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {(project.tags || []).join(' · ')}
              </p>
            </div>
          )}
        </aside>
      </div>

      {auditionRole && profile && (
        <AuditionModal
          role={auditionRole}
          project={project}
          profile={profile}
          onClose={() => setAuditionRole(null)}
          onSubmitted={loadData}
        />
      )}
      <DeleteProjectDialog
        project={deleteDialogOpen ? { id: project.id, title: project.title } : null}
        onClose={() => setDeleteDialogOpen(false)}
        onDeleted={() => navigate('/projects')}
      />
    </div>
  );
}
