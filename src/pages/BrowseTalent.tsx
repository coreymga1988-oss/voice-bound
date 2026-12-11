import { useState, useEffect } from 'react';
import { Search, X, Loader2 } from 'lucide-react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import TalentCard from '@/src/components/talent/TalentCard';
import type { PublicProfile } from '@/src/types/models';

const SKILL_FILTERS = [
  'Voice Acting',
  'Acting',
  'Singing',
  'Animation',
  'Video Editing',
  'Music',
  'Audio Engineering',
  'Writing',
  'Directing',
];

export default function BrowseTalent() {
  const [users, setUsers] = useState<PublicProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const q = query(collection(db, 'public_profiles'), orderBy('createdAt', 'desc'), limit(60));
        const snap = await getDocs(q);
        setUsers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PublicProfile, 'id'>) })));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'public_profiles');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const toggleSkill = (skill: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  };

  const filtered = users.filter((u) => {
    if (search) {
      const q = search.toLowerCase();
      const inName = (u.displayName || '').toLowerCase().includes(q);
      const inBio = (u.bio || '').toLowerCase().includes(q);
      const inTags = (u.voiceTags || []).some((t) => t.toLowerCase().includes(q));
      if (!inName && !inBio && !inTags) return false;
    }
    if (selectedSkills.length > 0) {
      const uSkills = (u.skills || []).map((s) => s.toLowerCase());
      if (!selectedSkills.some((sel) => uSkills.some((us) => us.includes(sel.toLowerCase())))) {
        return false;
      }
    }
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="mb-8">
        <div className="eyebrow mb-3">Find Talent</div>
        <h1 className="font-display text-4xl sm:text-5xl tracking-wide">Discover Creators</h1>
        <p className="text-muted-foreground mt-1 text-sm sm:text-base">
          Search voice actors, audio engineers, animators, and production specialists.
        </p>
      </div>

      <div className="neon-card p-5 mb-6 space-y-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, bio, or voice tag..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {SKILL_FILTERS.map((skill) => {
            const active = selectedSkills.includes(skill);
            return (
              <button
                key={skill}
                onClick={() => toggleSkill(skill)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary text-muted-foreground hover:text-foreground'
                }`}
              >
                {skill}
              </button>
            );
          })}
          {selectedSkills.length > 0 && (
            <button
              onClick={() => setSelectedSkills([])}
              className="px-3 py-1.5 rounded-lg text-xs text-muted-foreground hover:text-primary flex items-center gap-1"
            >
              <X className="w-3 h-3" /> Clear
            </button>
          )}
        </div>
      </div>

      <p className="text-xs font-tech uppercase tracking-widest text-muted-foreground mb-4 tabular-nums">
        {loading ? 'Loading...' : `${filtered.length} creators found`}
      </p>

      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="neon-card p-12 text-center text-muted-foreground">
          No creators found matching your filters.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filtered.map((creator) => (
            <TalentCard key={creator.id} creator={creator} />
          ))}
        </div>
      )}
    </div>
  );
}
