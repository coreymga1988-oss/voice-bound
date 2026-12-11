import { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '@/src/lib/firebase';
import { toJsDate } from '@/src/lib/dateUtils';
import type { PresenceHeartbeat } from '@/src/types/models';

export function usePresenceHeartbeat(uid?: string, userName?: string) {
  useEffect(() => {
    if (!uid) return;
    const sendHeartbeat = async () => {
      try {
        await setDoc(doc(db, 'presence', uid), {
          uid,
          userName: (userName || 'Creator').slice(0, 100),
          lastSeen: serverTimestamp(),
        });
      } catch {
        // Ignore transient presence errors
      }
    };
    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, 30000);
    return () => clearInterval(interval);
  }, [uid, userName]);
}

export function usePresenceMap(enabled = true) {
  const [map, setMap] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!enabled) return;
    const q = query(collection(db, 'presence'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const next: Record<string, boolean> = {};
        const now = Date.now();
        snap.docs.forEach((d) => {
          const data = d.data() as PresenceHeartbeat;
          const dt = toJsDate(data.lastSeen);
          next[data.uid] = Boolean(dt && now - dt.getTime() < 90000);
        });
        setMap(next);
      },
      () => {}
    );
    return unsub;
  }, [enabled]);
  return map;
}

export function OnlineDot({ online, className = '' }: { online?: boolean; className?: string }) {
  return (
    <span
      title={online ? 'Online' : 'Offline'}
      className={`inline-block w-2 h-2 rounded-full ${online ? 'bg-primary' : 'bg-muted-foreground/30'} ${className}`}
    />
  );
}
