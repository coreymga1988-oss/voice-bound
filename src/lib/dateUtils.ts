const TZ = 'America/New_York';

export function toJsDate(input: unknown): Date | null {
  if (!input) return null;
  if (input instanceof Date) return isNaN(input.getTime()) ? null : input;
  if (typeof input === 'string' || typeof input === 'number') {
    const d = new Date(input);
    return isNaN(d.getTime()) ? null : d;
  }
  if (typeof input === 'object' && input !== null && 'toDate' in input && typeof (input as { toDate: () => Date }).toDate === 'function') {
    return (input as { toDate: () => Date }).toDate();
  }
  if (typeof input === 'object' && input !== null && 'seconds' in input) {
    return new Date(Number((input as { seconds: number }).seconds) * 1000);
  }
  return null;
}

export function formatTimeET(input: unknown): string {
  const d = toJsDate(input);
  if (!d) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: TZ,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(d);
  } catch {
    return '';
  }
}

export function formatDateET(input: unknown): string {
  const d = toJsDate(input);
  if (!d) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: TZ,
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(d);
  } catch {
    return '';
  }
}

export function formatShortDateET(input: unknown): string {
  const d = toJsDate(input);
  if (!d) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: TZ,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(d);
  } catch {
    return '';
  }
}

export function formatDateKeyET(input: unknown): string {
  const d = toJsDate(input);
  if (!d) return 'today';
  try {
    const p = new Intl.DateTimeFormat('en-US', {
      timeZone: TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const get = (t: string) => p.find((x) => x.type === t)?.value;
    return `${get('year')}-${get('month')}-${get('day')}`;
  } catch {
    return 'today';
  }
}

export function formatRelativeTime(input: unknown): string {
  const d = toJsDate(input);
  if (!d) return '';
  const diffMs = d.getTime() - Date.now();
  const absSec = Math.round(Math.abs(diffMs) / 1000);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (absSec < 60) return rtf.format(Math.round(diffMs / 1000), 'second');
  const absMin = Math.round(absSec / 60);
  if (absMin < 60) return rtf.format(Math.round(diffMs / 60000), 'minute');
  const absHr = Math.round(absMin / 60);
  if (absHr < 24) return rtf.format(Math.round(diffMs / 3600000), 'hour');
  const absDay = Math.round(absHr / 24);
  if (absDay < 30) return rtf.format(Math.round(diffMs / 86400000), 'day');
  const absMonth = Math.round(absDay / 30);
  return rtf.format(Math.round(diffMs / (30 * 86400000)), 'month');
}

export function isDeadlinePast(deadline?: string): boolean {
  if (!deadline) return false;
  const d = toJsDate(deadline);
  if (!d) return false;
  return d.getTime() < Date.now();
}
