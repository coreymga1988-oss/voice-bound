import { useState, useEffect, useRef } from 'react';
import { Send, MessageSquare, Reply, X, Edit2, Trash2, Check } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import { formatDateET, formatDateKeyET, formatTimeET, toJsDate } from '@/src/lib/dateUtils';
import { renderMessageRichText } from '@/src/lib/textUtils';
import { createNotification } from '@/src/lib/notifyUtils';
import { clampStr } from '@/src/lib/validation';
import MentionTextarea from '@/src/components/studio/MentionTextarea';
import { OnlineDot, usePresenceMap } from '@/src/components/studio/OnlineIndicator';
import type { PublicProfile, StudioChatMessage, TypingIndicator } from '@/src/types/models';

export default function StudioChat() {
  const { profile, isAdmin, authReady } = useAuth();
  const presenceMap = usePresenceMap(Boolean(profile));

  const [messages, setMessages] = useState<StudioChatMessage[]>([]);
  const [users, setUsers] = useState<PublicProfile[]>([]);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<StudioChatMessage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [typingUsers, setTypingUsers] = useState<TypingIndicator[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getDocs(query(collection(db, 'public_profiles'), limit(100)))
      .then((snap) => setUsers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PublicProfile, 'id'>) }))))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!authReady || !profile) return;
    const q = query(collection(db, 'studio_chat'), orderBy('createdAt', 'asc'), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => setMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudioChatMessage, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'studio_chat')
    );
    return unsub;
  }, [authReady, profile]);

  useEffect(() => {
    if (!authReady || !profile) return;
    const q = query(collection(db, 'typing_indicators'), where('context', '==', 'studio_chat'), limit(15));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const active = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TypingIndicator, 'id'>) }))
          .filter((t) => {
            if (t.uid === profile.uid) return false;
            const dt = toJsDate(t.updatedAt);
            return Boolean(dt && now - dt.getTime() < 5000);
          });
        setTypingUsers(active);
      },
      () => {}
    );
    return unsub;
  }, [authReady, profile]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!profile) return null;

  const groupedByDay = messages.reduce<Record<string, StudioChatMessage[]>>((acc, msg) => {
    const key = formatDateKeyET(msg.createdAt);
    if (!acc[key]) acc[key] = [];
    acc[key].push(msg);
    return acc;
  }, {});

  const handleTyping = (val: string) => {
    setText(val);
    const id = `${profile.uid}_studio_chat`.slice(0, 120);
    setDoc(doc(db, 'typing_indicators', id), {
      uid: profile.uid,
      userName: clampStr(profile.displayName, 100),
      context: 'studio_chat',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  };

  const handleSend = async () => {
    if (!text.trim()) return;
    const content = clampStr(text, 3000);
    try {
      await addDoc(collection(db, 'studio_chat'), {
        content,
        authorUid: profile.uid,
        authorName: clampStr(profile.displayName, 100),
        authorAvatar: clampStr(profile.avatarUrl || '', 500),
        edited: false,
        replyToId: replyTo?.id || '',
        replyToContent: clampStr(replyTo?.content || '', 400),
        replyToAuthor: clampStr(replyTo?.authorName || '', 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setText('');
      setReplyTo(null);

      // Trigger @mention notifications
      const lower = content.toLowerCase();
      const mentioned = users.filter(
        (u) => u.uid !== profile.uid && lower.includes(`@${u.displayName.toLowerCase()}`)
      );
      await Promise.all(
        mentioned.map((u) =>
          createNotification({
            recipientUid: u.uid,
            senderUid: profile.uid,
            type: 'chat_mention',
            title: `${profile.displayName} mentioned you in Studio Chat`,
            body: content.slice(0, 140),
            link: '/studio/chat',
          })
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'studio_chat');
    }
  };

  const saveEdit = async (id: string) => {
    if (!editText.trim()) return;
    try {
      await updateDoc(doc(db, 'studio_chat', id), {
        content: clampStr(editText, 3000),
        edited: true,
        updatedAt: serverTimestamp(),
      });
      setEditingId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `studio_chat/${id}`);
    }
  };

  const deleteMsg = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'studio_chat', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `studio_chat/${id}`);
    }
  };

  const onlineCount = Object.values(presenceMap).filter(Boolean).length;

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="border-b border-border px-6 py-4 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-3xl tracking-wide">Studio Chat</h1>
            <p className="text-xs text-muted-foreground">Real-time voice cast & production channel</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
          <OnlineDot online={onlineCount > 0} />
          <span>{onlineCount} online</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {messages.length === 0 ? (
          <div className="text-center py-24 text-muted-foreground">
            <MessageSquare className="w-10 h-10 mx-auto mb-3 opacity-25" />
            <p className="font-display text-2xl text-foreground">Start The Studio Conversation</p>
            <p className="text-xs mt-1">Use @name to mention cast members or quote-reply any message.</p>
          </div>
        ) : (
          Object.entries(groupedByDay).map(([day, dayMsgs]) => (
            <div key={day} className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-border" />
                <span className="text-[11px] text-muted-foreground">{formatDateET(dayMsgs[0].createdAt)}</span>
                <div className="flex-1 h-px bg-border" />
              </div>

              {dayMsgs.map((msg) => {
                const canModify = isAdmin || msg.authorUid === profile.uid;
                return (
                  <div key={msg.id} className="flex items-start gap-3 group">
                    <div className="relative w-9 h-9 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden mt-0.5">
                      {msg.authorAvatar ? (
                        <img src={msg.authorAvatar} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      ) : (
                        msg.authorName.charAt(0).toUpperCase()
                      )}
                      <OnlineDot online={presenceMap[msg.authorUid]} className="absolute -bottom-0.5 -right-0.5 ring-2 ring-background" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2 text-xs">
                        <span className="font-semibold text-foreground">{msg.authorName}</span>
                        <span className="text-muted-foreground">{formatTimeET(msg.createdAt)}</span>
                        {msg.edited && <span className="italic text-muted-foreground">(edited)</span>}
                      </div>

                      {msg.replyToContent && (
                        <div className="mt-1 mb-1 px-3 py-1.5 rounded-lg border border-primary/25 bg-primary/5 text-xs text-muted-foreground max-w-xl">
                          <p className="font-medium text-primary mb-0.5">{msg.replyToAuthor}</p>
                          <p className="line-clamp-2">{msg.replyToContent}</p>
                        </div>
                      )}

                      {editingId === msg.id ? (
                        <div className="flex gap-2 mt-1 max-w-xl">
                          <input
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            className="flex-1 px-3 py-1.5 rounded-lg bg-secondary border border-border text-sm"
                          />
                          <button onClick={() => saveEdit(msg.id)} className="px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground">
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => setEditingId(null)} className="px-2.5 py-1.5 rounded-lg bg-secondary text-muted-foreground">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm text-foreground/95 leading-relaxed whitespace-pre-wrap mt-0.5">
                          {renderMessageRichText(msg.content)}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        onClick={() => setReplyTo(msg)}
                        className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground"
                        title="Reply"
                      >
                        <Reply className="w-3.5 h-3.5" />
                      </button>
                      {canModify && (
                        <>
                          <button
                            onClick={() => {
                              setEditingId(msg.id);
                              setEditText(msg.content);
                            }}
                            className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => deleteMsg(msg.id)}
                            className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
        {typingUsers.length > 0 && (
          <p className="text-xs text-primary italic">
            {typingUsers.map((t) => t.userName).join(', ')} typing...
          </p>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-border p-4 space-y-2 shrink-0 bg-card/40">
        {replyTo && (
          <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/25 text-xs">
            <span className="truncate text-muted-foreground">
              Replying to <strong className="text-primary">{replyTo.authorName}</strong>: {replyTo.content}
            </span>
            <button onClick={() => setReplyTo(null)} className="text-muted-foreground hover:text-foreground">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <div className="flex gap-2 items-end">
          <MentionTextarea
            value={text}
            onChange={handleTyping}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            users={users}
            placeholder="Message Voice Studio... (type @ to mention someone)"
            rows={2}
            className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm resize-none focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            onClick={handleSend}
            disabled={!text.trim()}
            className="px-4 py-3 rounded-xl bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40 transition-opacity shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
