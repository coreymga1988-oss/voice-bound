import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import type { PublicProfile } from '@/src/types/models';

export default function TalentCard({ creator }: { creator: PublicProfile }) {
  const displayName = creator.displayName || 'Creator';
  const topSkills = (creator.skills || []).slice(0, 3);
  const topTags = (creator.voiceTags || []).slice(0, 3);

  return (
    <Link to={`/profile/${creator.uid}`} className="group neon-card overflow-hidden flex flex-col">
      <div className="relative h-24 bg-gradient-to-br from-primary/20 via-secondary to-background overflow-hidden">
        {creator.coverImageUrl && (
          <img
            src={creator.coverImageUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        )}
      </div>

      <div className="px-5 pb-5 -mt-8 relative flex-1 flex flex-col">
        <div className="w-16 h-16 rounded-xl border-2 border-card bg-gradient-to-br from-primary to-accent flex items-center justify-center text-primary-foreground font-display text-2xl overflow-hidden shadow-lg">
          {creator.avatarUrl ? (
            <img src={creator.avatarUrl} alt={displayName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          ) : (
            displayName.charAt(0).toUpperCase()
          )}
        </div>

        <div className="mt-3">
          <h3 className="font-semibold text-base group-hover:text-primary transition-colors truncate">
            {displayName}
          </h3>
          <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
            {creator.location && (
              <span className="flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 text-primary/70" /> {creator.location}
              </span>
            )}
            {creator.isAvailable && (
              <span className="text-primary font-medium">Available</span>
            )}
          </div>
        </div>

        {creator.bio && (
          <p className="text-xs text-muted-foreground mt-2.5 line-clamp-2 leading-relaxed">
            {creator.bio}
          </p>
        )}

        {(topSkills.length > 0 || topTags.length > 0) && (
          <p className="text-xs text-muted-foreground/90 mt-3 truncate">
            {[...topSkills, ...topTags].join(' · ')}
          </p>
        )}

        <div className="mt-auto pt-3 flex items-center gap-3 text-xs text-muted-foreground tabular-nums border-t border-border/60">
          <span>{creator.submissionsCount || 0} auditions</span>
          <span aria-hidden="true">·</span>
          <span>{creator.projectsCount || 0} projects</span>
        </div>
      </div>
    </Link>
  );
}
