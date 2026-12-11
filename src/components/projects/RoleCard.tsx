import { useState } from 'react';
import { ChevronDown, ChevronUp, Mic, DollarSign, CheckCircle2 } from 'lucide-react';
import type { Audition, Role } from '@/src/types/models';

export default function RoleCard({
  role,
  isSignedIn,
  myAudition,
  onAudition,
  onSignIn,
}: {
  role: Role;
  isOwner?: boolean;
  isSignedIn: boolean;
  myAudition?: Audition;
  onAudition: () => void;
  onSignIn: () => void;
}) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="neon-card overflow-hidden">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full p-5 flex items-center justify-between gap-4 text-left hover:bg-secondary/40 transition-colors"
      >
        <div className="flex items-center gap-4 min-w-0">
          {role.roleImage ? (
            <img
              src={role.roleImage}
              alt={role.name}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-lg object-cover border border-border shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-lg bg-primary/10 border border-border flex items-center justify-center text-primary shrink-0">
              <Mic className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <h3 className="font-semibold text-base text-foreground truncate">{role.name}</h3>
            <p className="text-xs text-muted-foreground mt-0.5 capitalize flex items-center gap-2">
              <span>{role.roleType.replace(/_/g, ' ')}</span>
              <span aria-hidden="true">·</span>
              <span className={role.status === 'open' ? 'text-primary' : 'text-muted-foreground'}>
                {role.status}
              </span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs text-muted-foreground tabular-nums">
            {role.submissionsCount || 0} auditions
          </span>
          {expanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>

      {expanded && (
        <div className="px-5 pb-5 pt-3 border-t border-border/70 space-y-4">
          {role.description && (
            <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">{role.description}</p>
          )}

          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {role.genderPreference && role.genderPreference !== 'any' && (
              <span>Gender: <strong className="text-foreground capitalize">{role.genderPreference.replace('_', '-')}</strong></span>
            )}
            {role.ageRange && (
              <span>Age: <strong className="text-foreground">{role.ageRange}</strong></span>
            )}
            {role.paymentType && (
              <span className="capitalize">Pay: <strong className="text-foreground">{role.paymentType}</strong></span>
            )}
            {role.paymentAmount && (
              <span className="inline-flex items-center gap-1 text-primary">
                <DollarSign className="w-3.5 h-3.5" /> {role.paymentAmount}
              </span>
            )}
          </div>

          {role.auditionLines && (
            <div className="bg-secondary/70 border border-border rounded-lg p-4">
              <p className="font-tech text-[0.62rem] uppercase tracking-[0.2em] text-primary mb-2">
                Audition Lines
              </p>
              <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{role.auditionLines}</p>
            </div>
          )}

          {role.status === 'cast' && role.castUserName && (
            <div className="flex items-center gap-2 text-sm text-primary font-medium">
              <CheckCircle2 className="w-4 h-4" />
              Cast to {role.castUserName}
            </div>
          )}

          {myAudition && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-primary/10 border border-primary/30 text-xs">
              <span className="inline-flex items-center gap-1.5 text-primary font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Audition submitted ({myAudition.status})
              </span>
              {myAudition.audioUrl && (
                <a
                  href={myAudition.audioUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-foreground hover:text-primary underline"
                >
                  Listen
                </a>
              )}
            </div>
          )}

          {role.status === 'open' && (
            isSignedIn ? (
              <button
                onClick={onAudition}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity"
              >
                <Mic className="w-4 h-4" /> {myAudition ? 'Submit Another Take' : 'Submit Audition'}
              </button>
            ) : (
              <button
                onClick={onSignIn}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-primary/40 text-primary font-tech text-xs font-bold uppercase tracking-wider hover:bg-primary/10 transition-colors"
              >
                Sign In to Audition
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
