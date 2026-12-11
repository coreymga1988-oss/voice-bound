// Validation limits synchronized with firebase-blueprint.json & firestore.rules
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export function clampStr(val: string | undefined | null, maxLen: number): string {
  return (val || '').trim().slice(0, maxLen);
}

export function clampList(items: string[] | undefined | null, maxItems: number, itemMaxLen = 60): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((s) => String(s).trim().slice(0, itemMaxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length > 0 && id.length <= 128 && ID_PATTERN.test(id);
}

export function isValidHttpUrl(url: string): boolean {
  if (!url.trim()) return true;
  if (url.startsWith('/api/uploads/') || url.startsWith('/src/assets/')) return true;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function conversationIdFor(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__');
}
