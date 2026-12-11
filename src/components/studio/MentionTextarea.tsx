import { useState, useRef, useEffect } from 'react';
import type { PublicProfile } from '@/src/types/models';

export default function MentionTextarea({
  value,
  onChange,
  onKeyDown,
  users = [],
  placeholder,
  className = '',
  rows = 2,
}: {
  value: string;
  onChange: (val: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  users: PublicProfile[];
  placeholder?: string;
  className?: string;
  rows?: number;
}) {
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStart, setMentionStart] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const ref = useRef<HTMLTextAreaElement>(null);

  const filtered =
    mentionQuery !== null
      ? users
          .filter((u) => {
            const name = (u.displayName || '').toLowerCase();
            return name.includes(mentionQuery.toLowerCase());
          })
          .slice(0, 6)
      : [];

  useEffect(() => {
    setSelectedIdx(0);
  }, [mentionQuery]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const pos = e.target.selectionStart || 0;
    onChange(val);

    const textBefore = val.slice(0, pos);
    const match = textBefore.match(/@(\w*)$/);
    if (match) {
      setMentionStart(pos - match[0].length);
      setMentionQuery(match[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const insertMention = (u: PublicProfile) => {
    const name = u.displayName || 'User';
    const before = value.slice(0, mentionStart);
    const after = value.slice(mentionStart + 1 + (mentionQuery?.length || 0));
    const inserted = `${before}@${name} ${after}`;
    onChange(inserted);
    setMentionQuery(null);
    setTimeout(() => {
      if (ref.current) {
        ref.current.focus();
        const pos = before.length + name.length + 2;
        ref.current.setSelectionRange(pos, pos);
      }
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionQuery !== null && filtered.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(i + 1, filtered.length - 1));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertMention(filtered[selectedIdx]);
        return;
      }
      if (e.key === 'Escape') {
        setMentionQuery(null);
        return;
      }
    }
    onKeyDown?.(e);
  };

  return (
    <div className="relative flex-1">
      {mentionQuery !== null && filtered.length > 0 && (
        <div className="absolute bottom-full left-0 mb-1.5 w-64 bg-card border border-border rounded-xl shadow-2xl py-1 z-50">
          {filtered.map((u, idx) => (
            <button
              key={u.uid}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                insertMention(u);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors ${
                idx === selectedIdx ? 'bg-primary/15 text-primary' : 'text-foreground hover:bg-secondary'
              }`}
            >
              <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-[10px] font-bold shrink-0">
                {u.displayName.charAt(0).toUpperCase()}
              </div>
              <span className="font-medium truncate">{u.displayName}</span>
            </button>
          ))}
        </div>
      )}
      <textarea
        ref={ref}
        rows={rows}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={className}
      />
    </div>
  );
}
