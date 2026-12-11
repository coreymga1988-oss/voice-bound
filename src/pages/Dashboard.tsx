import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, FolderKanban, Mic, Clapperboard, Radio, ArrowRight, Loader2 } from 'lucide-react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import { formatRelativeTime } from '@/src/lib/dateUtils';
import type { Audition, Project } from '@/src/types/models';

export default function Dashboard() {
  const { isAuthenticated, profile, loginWithGoogle } = useAuth();
  const [myProjects, setMyProjects] = useState<Project[]>([]);
  const [myAuditions, setMyAuditions] = useState<Audition[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile?.uid) {
      setLoading(false);
      return;
    }
    const load = async () => {
      setLoading(true);
      try {
        const [projSnap, audSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'projects'),
              where('ownerUid', '==', profile.uid),
              orderBy('createdAt', 'desc'),
              limit(25)
            )
          ),
          getDocs(
            query(
              collection(db, 'auditions'),
              where('applicantUid', '==', profile.uid),
              orderBy('createdAt', 'desc'),
              limit(25)
            )
          ),
        ]);
        setMyProjects(projSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Project, 'id'>) })));
        setMyAuditions(audSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Audition, 'id'>) })));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'projects');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [profile?.uid]);

  if (!isAuthenticated || !profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">Sign In To Access Your Dashboard</h1>
        <p className="text-sm text-muted-foreground">Manage your casting calls, Producer Studio pipelines, and auditions.</p>
        <button onClick={loginWithGoogle} className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-widest">
          Sign In with Google
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <div className="eyebrow mb-3">Creator Hub</div>
          <h1 className="font-display text-4xl sm:text-5xl tracking-wide">
            Welcome Back, {profile.displayName}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/profile/edit"
            className="px-4 py-2 rounded-lg border border-border text-xs font-tech uppercase tracking-wider hover:border-primary/50 hover:text-primary transition-colors whitespace-nowrap"
          >
            Edit Profile
          </Link>
          <Link
            to="/studio"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-primary/40 text-primary text-xs font-tech uppercase tracking-wider hover:bg-primary/10 transition-colors whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5" /> Voice Studio
          </Link>
          <Link
            to="/create-project"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-tech font-bold uppercase tracking-wider hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> New Project
          </Link>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-4 mb-8 tabular-nums">
        <div className="neon-card p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
            <FolderKanban className="w-5 h-5" />
          </div>
          <div>
            <p className="font-display text-3xl">{myProjects.length}</p>
            <p className="text-xs text-muted-foreground">My Productions</p>
          </div>
        </div>
        <div className="neon-card p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-accent/15 text-accent flex items-center justify-center">
            <Mic className="w-5 h-5" />
          </div>
          <div>
            <p className="font-display text-3xl">{myAuditions.length}</p>
            <p className="text-xs text-muted-foreground">Submitted Auditions</p>
          </div>
        </div>
        <div className="neon-card p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
            <Clapperboard className="w-5 h-5" />
          </div>
          <div>
            <p className="font-display text-3xl">
              {myAuditions.filter((a) => a.status === 'cast' || a.status === 'shortlisted').length}
            </p>
            <p className="text-xs text-muted-foreground">Shortlisted / Cast</p>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-8">
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-2xl tracking-wide">My Casting Calls</h2>
            <Link to="/create-project" className="text-xs text-primary hover:underline flex items-center gap-1">
              Create new <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {myProjects.length === 0 ? (
            <div className="neon-card p-8 text-center space-y-3">
              <p className="text-sm text-muted-foreground">You haven’t launched any projects yet.</p>
              <Link
                to="/create-project"
                className="inline-block px-4 py-2 rounded-lg border border-border text-xs font-medium hover:border-primary/50"
              >
                Create Your First Project
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {myProjects.map((proj) => (
                <div key={proj.id} className="neon-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-sm truncate">{proj.title}</h3>
                      <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                        {proj.rolesCount || 0} roles · {proj.submissionsCount || 0} auditions ·{' '}
                        <span className="capitalize text-primary">{proj.status.replace('_', ' ')}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      to={`/projects/${proj.id}`}
                      className="flex-1 text-center py-1.5 rounded-lg border border-border text-xs hover:border-primary/40 transition-colors"
                    >
                      Public Page
                    </Link>
                    <Link
                      to={`/producer/${proj.id}`}
                      className="flex-1 text-center py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-1"
                    >
                      <Clapperboard className="w-3.5 h-3.5" /> Producer Studio
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-2xl tracking-wide">My Auditions</h2>
            <Link to="/projects" className="text-xs text-primary hover:underline flex items-center gap-1">
              Browse jobs <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {myAuditions.length === 0 ? (
            <div className="neon-card p-8 text-center space-y-3">
              <p className="text-sm text-muted-foreground">No auditions submitted yet.</p>
              <Link
                to="/projects"
                className="inline-block px-4 py-2 rounded-lg border border-border text-xs font-medium hover:border-primary/50"
              >
                Browse Casting Calls
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {myAuditions.map((aud) => (
                <div key={aud.id} className="neon-card p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link to={`/projects/${aud.projectId}`} className="font-semibold text-sm hover:text-primary truncate block">
                        {aud.projectTitle || 'Casting Project'} {aud.roleName ? `— ${aud.roleName}` : ''}
                      </Link>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Submitted {formatRelativeTime(aud.createdAt)}
                      </p>
                    </div>
                    <span className="font-tech text-[0.65rem] uppercase tracking-wider text-primary capitalize shrink-0">
                      {aud.status}
                    </span>
                  </div>
                  {aud.audioUrl && (
                    <audio controls className="w-full h-8">
                      <source src={aud.audioUrl} />
                    </audio>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
