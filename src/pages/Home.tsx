import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Mic, Users, Clapperboard, Radio } from 'lucide-react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import ProjectCard from '@/src/components/projects/ProjectCard';
import type { Project } from '@/src/types/models';

const PILLARS = [
  {
    icon: Mic,
    title: '01. Open Casting Calls',
    body: 'Post anime dubs, indie games, and audio dramas with character breakdowns, audition lines, and direct audio review.',
  },
  {
    icon: Clapperboard,
    title: '02. Producer Pipeline',
    body: 'Rate auditions 1–5 stars, shortlist finalists, cast roles in one click, and monitor episode script-to-mix progress.',
  },
  {
    icon: Radio,
    title: '03. Voice Studio Hub',
    body: 'Private production hub with materials, finished line submission tracking, @mention team chat, DMs, and premiere screenings.',
  },
];

export default function Home() {
  const { isAuthenticated, loginWithGoogle } = useAuth();
  const [featuredProjects, setFeaturedProjects] = useState<Project[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'projects'), orderBy('createdAt', 'desc'), limit(3));
    getDocs(q)
      .then((snap) => {
        setFeaturedProjects(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Project, 'id'>) })));
      })
      .catch(() => {});
  }, []);

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 grid-bg pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 lg:py-24 relative grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <div className="eyebrow mb-4">Press Play Voice Studio</div>
            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl leading-[0.94] tracking-wide max-w-2xl">
              Cast, Direct, And{' '}
              <span className="text-gradient">Produce Together.</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-xl leading-relaxed">
              The official casting marketplace and production studio for voice actors, anime localization teams, and indie creators.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/projects"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-widest hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                Browse Casting Calls <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/talent"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-border bg-card/60 text-foreground font-tech text-xs uppercase tracking-widest hover:border-primary/50 hover:text-primary transition-colors whitespace-nowrap"
              >
                <Users className="w-4 h-4" /> Find Talent
              </Link>
              {isAuthenticated ? (
                <Link
                  to="/studio"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-primary font-tech text-xs uppercase tracking-widest hover:underline whitespace-nowrap"
                >
                  Open Voice Studio <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <button
                  onClick={loginWithGoogle}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-primary font-tech text-xs uppercase tracking-widest hover:underline whitespace-nowrap"
                >
                  Sign In to Studio <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="neon-card overflow-hidden h-full min-h-[260px]">
              <img
                src="/src/assets/images/hero_studio_booth_1797019703257.jpg"
                alt="Voice actor recording inside Press Play studio booth"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Live Casting Calls */}
      {featuredProjects.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <div className="eyebrow mb-3">Now Casting</div>
              <h2 className="font-display text-4xl sm:text-5xl tracking-wide">Latest Productions</h2>
            </div>
            <Link
              to="/projects"
              className="font-tech text-xs uppercase tracking-widest text-primary hover:underline inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              See all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {featuredProjects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        </section>
      )}

      {/* Pillars */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16 border-t border-border/60">
        <div className="eyebrow mb-3">End-To-End Workflow</div>
        <h2 className="font-display text-4xl sm:text-5xl tracking-wide max-w-2xl">
          Built For Cast, Crew, And Showrunners
        </h2>
        <div className="grid md:grid-cols-3 gap-5 mt-8">
          {PILLARS.map((pillar) => (
            <div key={pillar.title} className="neon-card p-6">
              <pillar.icon className="w-6 h-6 text-primary mb-4" />
              <h3 className="font-display text-2xl tracking-wide">{pillar.title}</h3>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{pillar.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
