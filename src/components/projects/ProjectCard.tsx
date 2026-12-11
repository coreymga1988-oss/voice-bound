import { Link } from 'react-router-dom';
import { Clock, Users, Mic } from 'lucide-react';
import type { Project } from '@/src/types/models';
import { formatRelativeTime, toJsDate } from '@/src/lib/dateUtils';

export default function ProjectCard({ project }: { project: Project }) {
  const deadlineDate = toJsDate(project.deadline);
  const isUrgent = Boolean(deadlineDate && deadlineDate.getTime() - Date.now() < 48 * 3600 * 1000 && deadlineDate.getTime() > Date.now());

  return (
    <Link
      to={`/projects/${project.id}`}
      className="group neon-card overflow-hidden flex flex-col"
    >
      <div className="relative aspect-[4/3] bg-gradient-to-br from-primary/15 via-secondary to-background overflow-hidden">
        {project.coverImage ? (
          <img
            src={project.coverImage}
            alt={project.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-primary/40">
            <Mic className="w-10 h-10" />
            <span className="font-tech text-[0.6rem] uppercase tracking-[0.2em]">Casting Call</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
        <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2 text-xs text-foreground/90">
          <span className="font-tech text-[0.65rem] uppercase tracking-widest text-primary">
            {project.paymentType}
            {project.isFeatured ? ' · Featured' : ''}
          </span>
          <span className="font-tech text-[0.6rem] uppercase tracking-widest text-muted-foreground">
            {project.isOriginal === false ? 'Fan Project' : 'Original'}
          </span>
        </div>
      </div>

      <div className="p-5 flex-1 flex flex-col">
        <div className="text-xs text-muted-foreground mb-1 flex items-center gap-1.5">
          <span className="capitalize">{(project.projectType || 'other').replace(/_/g, ' ')}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">by {project.ownerName || 'Anonymous'}</span>
        </div>

        <h3 className="font-display text-2xl tracking-wide leading-tight group-hover:text-primary transition-colors line-clamp-1">
          {project.title}
        </h3>

        {project.shortDescription && (
          <p className="text-sm text-muted-foreground mt-2 line-clamp-2 leading-relaxed">
            {project.shortDescription}
          </p>
        )}

        <div className="mt-auto pt-4 flex items-center gap-4 text-xs text-muted-foreground tabular-nums border-t border-border/60">
          <span className="flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-primary/80" /> {project.rolesCount || 0} roles
          </span>
          <span className="flex items-center gap-1">
            <Mic className="w-3.5 h-3.5 text-primary/80" /> {project.submissionsCount || 0} auditions
          </span>
          {deadlineDate && (
            <span className={`ml-auto flex items-center gap-1 ${isUrgent ? 'text-accent font-medium' : ''}`}>
              <Clock className="w-3.5 h-3.5" /> {formatRelativeTime(deadlineDate)}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
