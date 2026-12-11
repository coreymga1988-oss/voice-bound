export const BOOTSTRAPPED_ADMIN_EMAIL = 'coreym.ga1988@gmail.com';

export const db = { __tursoDb: true } as const;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const message = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: message,
    operationType,
    path,
  };
  console.error('Database Error:', JSON.stringify(errInfo));
  throw new Error(message);
}

export interface DocRef {
  __kind: 'doc';
  id: string;
  path: string;
  segments: string[];
}

export interface CollectionRef {
  __kind: 'collection';
  path: string;
  segments: string[];
}

export type QueryConstraint =
  | { kind: 'where'; field: string; op: '==' | 'in' | 'array-contains'; value: unknown }
  | { kind: 'orderBy'; field: string; direction: 'asc' | 'desc' }
  | { kind: 'limit'; count: number };

export interface QueryRef {
  __kind: 'query';
  path: string;
  segments: string[];
  filters: Array<{ field: string; op: '==' | 'in' | 'array-contains'; value: unknown }>;
  orders: Array<{ field: string; direction: 'asc' | 'desc' }>;
  limitCount: number;
}

export interface DocSnapshot {
  id: string;
  exists: () => boolean;
  data: () => Record<string, any> | undefined;
}

export interface QueryDocSnapshot {
  id: string;
  data: () => Record<string, any>;
}

export interface QuerySnapshot {
  empty: boolean;
  size: number;
  docs: QueryDocSnapshot[];
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return 'd_' + crypto.randomUUID().replace(/-/g, '').slice(0, 20);
  }
  return 'd_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function collection(
  parent: typeof db | DocRef,
  ...pathSegments: string[]
): CollectionRef {
  const base = '__kind' in parent && parent.__kind === 'doc' ? parent.segments : [];
  const cleaned = pathSegments.flatMap((s) => String(s).split('/').filter(Boolean));
  const segments = [...base, ...cleaned];
  return {
    __kind: 'collection',
    segments,
    path: segments.join('/'),
  };
}

export function doc(
  parent: typeof db | CollectionRef | DocRef,
  ...pathSegments: string[]
): DocRef {
  if ('__kind' in parent && parent.__kind === 'collection' && pathSegments.length === 0) {
    const newId = generateId();
    const segments = [...parent.segments, newId];
    return { __kind: 'doc', id: newId, segments, path: segments.join('/') };
  }
  const base = '__kind' in parent ? parent.segments : [];
  const cleaned = pathSegments.flatMap((s) => String(s).split('/').filter(Boolean));
  const segments = [...base, ...cleaned];
  const id = segments[segments.length - 1] || generateId();
  return {
    __kind: 'doc',
    id,
    segments,
    path: segments.join('/'),
  };
}

export function where(
  field: string,
  op: '==' | 'in' | 'array-contains',
  value: unknown
): QueryConstraint {
  return { kind: 'where', field, op, value };
}

export function orderBy(field: string, direction: 'asc' | 'desc' = 'asc'): QueryConstraint {
  return { kind: 'orderBy', field, direction };
}

export function limit(count: number): QueryConstraint {
  return { kind: 'limit', count };
}

export function query(
  target: CollectionRef | QueryRef,
  ...constraints: QueryConstraint[]
): QueryRef {
  const filters = target.__kind === 'query' ? [...target.filters] : [];
  const orders = target.__kind === 'query' ? [...target.orders] : [];
  let limitCount = target.__kind === 'query' ? target.limitCount : 100;

  for (const c of constraints) {
    if (c.kind === 'where') {
      filters.push({ field: c.field, op: c.op, value: c.value });
    } else if (c.kind === 'orderBy') {
      orders.push({ field: c.field, direction: c.direction });
    } else if (c.kind === 'limit') {
      limitCount = c.count;
    }
  }

  return {
    __kind: 'query',
    path: target.path,
    segments: target.segments,
    filters,
    orders,
    limitCount,
  };
}

export function serverTimestamp() {
  return { __op: 'serverTimestamp' };
}

export function increment(value: number) {
  return { __op: 'increment', value };
}

// Local mutation event bus so onSnapshot listeners refresh immediately after local writes
const listeners = new Set<(changedTable: string) => void>();

function tableKeyFromSegments(segments: string[]): string {
  if (segments.length <= 2) return segments[0] || '';
  return `${segments[0]}.${segments[2]}`;
}

function notifyChange(tables: string[]) {
  for (const cb of listeners) {
    for (const t of tables) {
      cb(t);
    }
  }
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'X-PressPlay-Client': '1',
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (init?.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const resp = await fetch(url, {
    ...init,
    credentials: 'include',
    headers,
  });
  const data = (await resp.json().catch(() => ({}))) as T & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || `Request failed (${resp.status})`);
  }
  return data;
}

export async function getDoc(docRef: DocRef): Promise<DocSnapshot> {
  const res = await apiJson<{ exists: boolean; id?: string; data: Record<string, any> | null }>(
    `/api/db/doc?path=${encodeURIComponent(docRef.path)}`
  );
  return {
    id: res.id || docRef.id,
    exists: () => Boolean(res.exists && res.data),
    data: () => (res.data ? { ...res.data } : undefined),
  };
}

export async function getDocs(target: CollectionRef | QueryRef): Promise<QuerySnapshot> {
  const body =
    target.__kind === 'query'
      ? {
          segments: target.segments,
          filters: target.filters,
          orders: target.orders,
          limit: target.limitCount,
        }
      : {
          segments: target.segments,
          filters: [],
          orders: [],
          limit: 100,
        };

  const res = await apiJson<{ docs: Array<Record<string, any>> }>('/api/db/query', {
    method: 'POST',
    body: JSON.stringify(body),
  });

  const docs: QueryDocSnapshot[] = (res.docs || []).map((row) => ({
    id: String(row.id),
    data: () => ({ ...row }),
  }));

  return {
    empty: docs.length === 0,
    size: docs.length,
    docs,
  };
}

export async function setDoc(docRef: DocRef, data: Record<string, any>): Promise<void> {
  await apiJson('/api/db/mutate', {
    method: 'POST',
    body: JSON.stringify({ op: 'set', segments: docRef.segments, data }),
  });
  notifyChange([tableKeyFromSegments(docRef.segments)]);
}

export async function addDoc(
  colRef: CollectionRef,
  data: Record<string, any>
): Promise<{ id: string }> {
  const res = await apiJson<{ id: string }>('/api/db/mutate', {
    method: 'POST',
    body: JSON.stringify({ op: 'add', segments: colRef.segments, data }),
  });
  notifyChange([tableKeyFromSegments(colRef.segments)]);
  return { id: res.id };
}

export async function updateDoc(docRef: DocRef, data: Record<string, any>): Promise<void> {
  await apiJson('/api/db/mutate', {
    method: 'POST',
    body: JSON.stringify({ op: 'update', segments: docRef.segments, data }),
  });
  notifyChange([tableKeyFromSegments(docRef.segments)]);
}

export async function deleteDoc(docRef: DocRef): Promise<void> {
  await apiJson('/api/db/mutate', {
    method: 'POST',
    body: JSON.stringify({ op: 'delete', segments: docRef.segments }),
  });
  notifyChange([tableKeyFromSegments(docRef.segments)]);
}

export function writeBatch(_dbRef: typeof db) {
  const ops: Array<{ op: 'set' | 'update' | 'delete'; segments: string[]; data?: Record<string, any> }> = [];
  const touchedTables = new Set<string>();

  return {
    set(docRef: DocRef, data: Record<string, any>) {
      ops.push({ op: 'set', segments: docRef.segments, data });
      touchedTables.add(tableKeyFromSegments(docRef.segments));
    },
    update(docRef: DocRef, data: Record<string, any>) {
      ops.push({ op: 'update', segments: docRef.segments, data });
      touchedTables.add(tableKeyFromSegments(docRef.segments));
    },
    delete(docRef: DocRef) {
      ops.push({ op: 'delete', segments: docRef.segments });
      touchedTables.add(tableKeyFromSegments(docRef.segments));
    },
    async commit() {
      if (ops.length === 0) return;
      await apiJson('/api/db/mutate', {
        method: 'POST',
        body: JSON.stringify({ batch: ops }),
      });
      notifyChange(Array.from(touchedTables));
    },
  };
}

export function onSnapshot(
  target: DocRef,
  onNext: (snap: DocSnapshot) => void,
  onError?: (err: unknown) => void
): () => void;
export function onSnapshot(
  target: CollectionRef | QueryRef,
  onNext: (snap: QuerySnapshot) => void,
  onError?: (err: unknown) => void
): () => void;
export function onSnapshot(
  target: DocRef | CollectionRef | QueryRef,
  onNext: (snap: any) => void,
  onError?: (err: unknown) => void
): () => void {
  let active = true;
  let inFlight = false;
  const tableKey = tableKeyFromSegments(target.segments);
  const pollMs =
    tableKey === 'studio_chat' || tableKey === 'direct_messages' || tableKey === 'typing_indicators'
      ? 2500
      : 5000;

  const runFetch = async () => {
    if (!active || inFlight) return;
    inFlight = true;
    try {
      if (target.__kind === 'doc') {
        const snap = await getDoc(target);
        if (active) onNext(snap);
      } else {
        const snap = await getDocs(target);
        if (active) onNext(snap);
      }
    } catch (err) {
      if (active && onError) onError(err);
    } finally {
      inFlight = false;
    }
  };

  runFetch();

  const timer = window.setInterval(() => {
    if (!document.hidden) {
      runFetch();
    }
  }, pollMs);

  const onVisibility = () => {
    if (!document.hidden) runFetch();
  };
  document.addEventListener('visibilitychange', onVisibility);

  const onLocalMutation = (changedTable: string) => {
    if (changedTable === tableKey) {
      runFetch();
    }
  };
  listeners.add(onLocalMutation);

  return () => {
    active = false;
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisibility);
    listeners.delete(onLocalMutation);
  };
}
