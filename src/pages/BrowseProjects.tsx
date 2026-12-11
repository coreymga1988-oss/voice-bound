import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Plus, Sparkles } from 'lucide-react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import { seedSampleProjects } from '@/src/lib/seedProjects';
import ProjectCard from '@/src/components/projects/ProjectCard';
import ProjectFilters, { type ProjectFilterState } from '@/src/components/projects/ProjectFilters';
import type { Project, RoleType } from '@/src/types/models';

export default function BrowseProjects() {
  const { isAuthenticated, profile } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [roleTypesByProject, setRoleTypesByProject] = useState<Record<string, RoleType[]>>({});
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [filters, setFilters] = useState<ProjectFilterState>({
    search: '',
    roleTypes: [],
    payment: 'All',
    origin: 'All',
    projectType: 'All',
  });

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const q = query(collection(db, 'projects'), orderBy('createdAt', 'desc'), limit(50));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Project, 'id'>) }));
      setProjects(list);

      // Load role types for each project so roleTypes filter works accurately
      const roleMap: Record<string, RoleType[]> = {};
      await Promise.all(
        list.map(async (p) => {
          try {
            const rolesSnap = await getDocs(query(collection(db, 'projects', p.id, 'roles'), limit(30)));
            roleMap[p.id] = rolesSnap.docs.map((rd) => rd.data().roleType as RoleType);
          } catch {
            roleMap[p.id] = [];
          }
        })
      );
      setRoleTypesByProject(roleMap);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'projects');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleSeedSamples = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      const seeded = await seedSampleProjects(profile.uid, profile.displayName);
      if (seeded) {
        toast.success('Sample casting calls loaded!');
        await loadProjects();
      } else {
        toast.info('Sample casting calls are already loaded.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load sample projects');
    } finally {
      setSeeding(false);
    }
  };

  const filtered = projects.filter((p) => {
    if (filters.search) {
      const q = filters.search.toLowerCase();
      const inTitle = p.title.toLowerCase().includes(q);
      const inDesc = p.description.toLowerCase().includes(q);
      const inTags = (p.tags || []).some((t) => t.toLowerCase().includes(q));
      if (!inTitle && !inDesc && !inTags) return false;
    }
    if (filters.payment !== 'All' && p.paymentType !== filters.payment.toLowerCase()) return false;
    if (filters.origin === 'Original' && p.isOriginal === false) return false;
    if (filters.origin === 'Fan' && p.isOriginal !== false) return false;
    if (
      filters.projectType !== 'All' &&
      p.projectType !== filters.projectType.toLowerCase().replace(/ /g, '_')
    ) {
      return false;
    }
    if (filters.roleTypes.length > 0) {
      const pRoles = roleTypesByProject[p.id] || [];
      if (!filters.roleTypes.some((rt) => pRoles.includes(rt))) return false;
    }
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <div className="eyebrow mb-3">Find Jobs</div>
          <h1 className="font-display text-4xl sm:text-5xl tracking-wide">Browse Casting Calls</h1>
          <p className="text-muted-foreground mt-1 text-sm sm:text-base">
            Audition for anime dubs, indie games, audio dramas, and creative productions.
          </p>
        </div>
        {isAuthenticated && (
          <Link
            to="/create-project"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" /> Post Casting Call
          </Link>
        )}
      </div>

      <div className="grid lg:grid-cols-4 gap-6 items-start">
        <aside className="lg:col-span-1">
          <ProjectFilters filters={filters} onChange={setFilters} />
        </aside>

        <div className="lg:col-span-3">
          <div className="flex items-center justify-between mb-4">
            <p className="text-xs font-tech uppercase tracking-widest text-muted-foreground tabular-nums">
              {loading ? 'Loading...' : `${filtered.length} projects found`}
            </p>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-24">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="neon-card p-10 text-center space-y-4">
              <p className="text-muted-foreground">No casting calls match your current filters.</p>
              {projects.length === 0 && isAuthenticated && (
                <button
                  onClick={handleSeedSamples}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-primary/50 text-primary text-xs font-tech uppercase tracking-wider hover:bg-primary/10 transition-colors"
                >
                  {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Load Sample Casting Calls
                </button>
              )}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {filtered.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
