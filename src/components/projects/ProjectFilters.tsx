import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { RoleType } from '@/src/types/models';

export interface ProjectFilterState {
  search: string;
  roleTypes: RoleType[];
  payment: string;
  origin: string;
  projectType: string;
}

const ROLE_TYPE_OPTIONS: { value: RoleType; label: string }[] = [
  { value: 'voice_actor', label: 'Voice Actor' },
  { value: 'singer', label: 'Singer' },
  { value: 'audio_engineer', label: 'Audio Engineer' },
  { value: 'animator', label: 'Animator' },
  { value: 'video_editor', label: 'Video Editor' },
  { value: 'writer', label: 'Writer' },
  { value: 'musician', label: 'Musician' },
  { value: 'director', label: 'Director' },
];

const PAYMENT_OPTIONS = ['All', 'Paid', 'Unpaid', 'Deferred'];
const ORIGIN_OPTIONS = ['All', 'Original', 'Fan'];
const PROJECT_TYPES = [
  'All',
  'Animation',
  'Videogame',
  'Audio Drama',
  'Visual Novel',
  'Podcast',
  'Fandub',
  'Audiobook',
  'Short Film',
  'Web Series',
  'Music',
  'Other',
];

export default function ProjectFilters({
  filters,
  onChange,
}: {
  filters: ProjectFilterState;
  onChange: (next: ProjectFilterState) => void;
}) {
  const toggleRoleType = (rt: RoleType) => {
    const next = filters.roleTypes.includes(rt)
      ? filters.roleTypes.filter((x) => x !== rt)
      : [...filters.roleTypes, rt];
    onChange({ ...filters, roleTypes: next });
  };

  const hasActive =
    Boolean(filters.search) ||
    filters.roleTypes.length > 0 ||
    filters.payment !== 'All' ||
    filters.origin !== 'All' ||
    filters.projectType !== 'All';

  return (
    <div className="neon-card p-5 space-y-5">
      <div className="flex items-center justify-between">
        <span className="font-tech text-[0.7rem] uppercase tracking-[0.18em] text-primary flex items-center gap-2">
          <SlidersHorizontal className="w-3.5 h-3.5" /> Filters
        </span>
        {hasActive && (
          <button
            onClick={() =>
              onChange({
                search: '',
                roleTypes: [],
                payment: 'All',
                origin: 'All',
                projectType: 'All',
              })
            }
            className="text-xs text-muted-foreground hover:text-primary flex items-center gap-1"
          >
            <X className="w-3 h-3" /> Reset
          </button>
        )}
      </div>

      <div>
        <label className="text-xs text-muted-foreground block mb-1.5">Search</label>
        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder="Title, tags, description..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>

      <div>
        <label className="text-xs text-muted-foreground block mb-2">Role Needed</label>
        <div className="space-y-1.5">
          {ROLE_TYPE_OPTIONS.map((rt) => {
            const active = filters.roleTypes.includes(rt.value);
            return (
              <label key={rt.value} className="flex items-center gap-2.5 text-sm cursor-pointer select-none py-0.5">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => toggleRoleType(rt.value)}
                  className="rounded border-border accent-[#2bdc70]"
                />
                <span className={active ? 'text-foreground font-medium' : 'text-muted-foreground'}>
                  {rt.label}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div>
        <label className="text-xs text-muted-foreground block mb-2">Compensation</label>
        <div className="grid grid-cols-2 gap-1.5">
          {PAYMENT_OPTIONS.map((opt) => (
            <button
              key={opt}
              onClick={() => onChange({ ...filters, payment: opt })}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                filters.payment === opt
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary text-muted-foreground hover:text-foreground'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="text-xs text-muted-foreground block mb-2">Origin</label>
        <div className="grid grid-cols-3 gap-1.5">
          {ORIGIN_OPTIONS.map((opt) => (
            <button
              key={opt}
              onClick={() => onChange({ ...filters, origin: opt })}
              className={`px-2 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                filters.origin === opt
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary text-muted-foreground hover:text-foreground'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="text-xs text-muted-foreground block mb-1.5">Project Type</label>
        <select
          value={filters.projectType}
          onChange={(e) => onChange({ ...filters, projectType: e.target.value })}
          className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        >
          {PROJECT_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
