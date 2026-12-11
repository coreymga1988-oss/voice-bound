import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Send,
  Mail,
  Reply,
  X,
  Edit2,
  Trash2,
  Check,
  Search,
  Plus,
} from 'lucide-react';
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
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import { formatDateET, formatDateKeyET, formatTimeET, toJsDate } from '@/src/lib/dateUtils';
import { renderMessageRichText } from '@/src/lib/textUtils';
import { createNotification } from '@/src/lib/notifyUtils';
import { clampStr, conversationIdFor } from '@/src/lib/validation';
import { OnlineDot, usePresenceMap } from '@/src/components/studio/OnlineIndicator';
import type { DirectMessage, PublicProfile, TypingIndicator } from '@/src/types/models';

export default function DirectMessagesPanel({ compact = false }: { compact?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialToUid = searchParams.get('to') || '';
  const { profile, authReady } = useAuth();
  const presenceMap = usePresenceMap(Boolean(profile));

  const [allUsers, setAllUsers] = useState<PublicProfile[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [selectedUid, setSelectedUid] = useState<string>(initialToUid);
  const [userSearch, setUserSearch] = useState('');
  const [showNewPicker, setShowNewPicker] = useState(false);

  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<DirectMessage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [typingUsers, setTypingUsers] = useState<TypingIndicator[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialToUid) setSelectedUid(initialToUid);
  }, [initialToUid]);

  // Load directory of creators so users can start or view conversations
  useEffect(() => {
    getDocs(query(collection(db, 'public_profiles'), limit(100)))
      .then((snap) => {
        setAllUsers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PublicProfile, 'id'>) })));
      })
      .catch(() => {});
  }, []);

  // Real-time scoped DM subscription (strictly participants array-contains uid)
  useEffect(() => {
    if (!authReady || !profile?.uid) return;
    const q = query(
      collection(db, 'direct_messages'),
      where('participants', 'array-contains', profile.uid),
      orderBy('createdAt', 'asc'),
      limit(200)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DirectMessage, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'direct_messages')
    );
    return unsub;
  }, [authReady, profile?.uid]);

  // Real-time typing indicators for selected DM
  useEffect(() => {
    if (!authReady || !profile?.uid || !selectedUid) {
      setTypingUsers([]);
      return;
    }
    const ctx = `dm:${conversationIdFor(profile.uid, selectedUid)}`;
    const q = query(collection(db, 'typing_indicators'), where('context', '==', ctx), limit(10));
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
  }, [authReady, profile?.uid, selectedUid]);

  // Mark incoming messages in active conversation as read
  useEffect(() => {
    if (!profile?.uid || !selectedUid) return;
    const unread = messages.filter(
      (m) => m.senderUid === selectedUid && m.recipientUid === profile.uid && !m.read
    );
    unread.forEach((m) => {
      updateDoc(doc(db, 'direct_messages', m.id), {
        read: true,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    });
  }, [messages, profile?.uid, selectedUid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedUid]);

  if (!profile) return null;

  const userByUid: Record<string, PublicProfile> = {};
  allUsers.forEach((u) => {
    userByUid[u.uid] = u;
  });

  // Build conversation partner UIDs from messages + selectedUid
  const convoMap: Record<string, { uid: string; name: string; lastMsg?: DirectMessage; unread: number }> = {};
  messages.forEach((m) => {
    const otherUid = m.senderUid === profile.uid ? m.recipientUid : m.senderUid;
    const otherName =
      userByUid[otherUid]?.displayName ||
      (m.senderUid === profile.uid ? m.recipientName : m.senderName) ||
      'Creator';
    if (!convoMap[otherUid]) {
      convoMap[otherUid] = { uid: otherUid, name: otherName, lastMsg: m, unread: 0 };
    } else {
      convoMap[otherUid].lastMsg = m;
    }
    if (m.senderUid === otherUid && m.recipientUid === profile.uid && !m.read) {
      convoMap[otherUid].unread += 1;
    }
  });

  if (selectedUid && !convoMap[selectedUid] && selectedUid !== profile.uid) {
    convoMap[selectedUid] = {
      uid: selectedUid,
      name: userByUid[selectedUid]?.displayName || 'Creator',
      unread: 0,
    };
  }

  const conversations = Object.values(convoMap).sort((a, b) => {
    const da = toJsDate(a.lastMsg?.createdAt)?.getTime() || Date.now();
    const dbTime = toJsDate(b.lastMsg?.createdAt)?.getTime() || Date.now();
    return dbTime - da;
  });

  const activePartner = selectedUid ? convoMap[selectedUid] || { uid: selectedUid, name: userByUid[selectedUid]?.displayName || 'Creator', unread: 0 } : null;
  const activeMessages = selectedUid
    ? messages.filter(
        (m) =>
          (m.senderUid === profile.uid && m.recipientUid === selectedUid) ||
          (m.senderUid === selectedUid && m.recipientUid === profile.uid)
      )
    : [];

  const groupedByDay = activeMessages.reduce<Record<string, DirectMessage[]>>((acc, msg) => {
    const key = formatDateKeyET(msg.createdAt);
    if (!acc[key]) acc[key] = [];
    acc[key].push(msg);
    return acc;
  }, {});

  const handleTyping = (val: string) => {
    setText(val);
    if (!selectedUid) return;
    const ctx = `dm:${conversationIdFor(profile.uid, selectedUid)}`;
    const indicatorId = `${profile.uid}_${ctx}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    setDoc(doc(db, 'typing_indicators', indicatorId), {
      uid: profile.uid,
      userName: clampStr(profile.displayName, 100),
      context: ctx,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  };

  const handleSend = async () => {
    if (!text.trim() || !selectedUid || selectedUid === profile.uid) return;
    const content = clampStr(text, 3000);
    const partnerName = activePartner?.name || 'Creator';
    try {
      await addDoc(collection(db, 'direct_messages'), {
        conversationId: conversationIdFor(profile.uid, selectedUid),
        participants: [profile.uid, selectedUid].sort(),
        senderUid: profile.uid,
        senderName: clampStr(profile.displayName, 100),
        recipientUid: selectedUid,
        recipientName: clampStr(partnerName, 100),
        content,
        edited: false,
        read: false,
        replyToId: replyTo?.id || '',
        replyToContent: clampStr(replyTo?.content || '', 400),
        replyToAuthor: clampStr(replyTo?.senderName || '', 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setText('');
      setReplyTo(null);
      await createNotification({
        recipientUid: selectedUid,
        senderUid: profile.uid,
        type: 'dm',
        title: `DM from ${profile.displayName}`,
        body: content.slice(0, 120),
        link: `/studio/dms?to=${profile.uid}`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'direct_messages');
    }
  };

  const saveEdit = async (id: string) => {
    if (!editText.trim()) return;
    try {
      await updateDoc(doc(db, 'direct_messages', id), {
        content: clampStr(editText, 3000),
        edited: true,
        updatedAt: serverTimestamp(),
      });
      setEditingId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `direct_messages/${id}`);
    }
  };

  const deleteMessage = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'direct_messages', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `direct_messages/${id}`);
    }
  };

  const deleteConversation = async () => {
    if (!selectedUid) return;
    try {
      await Promise.all(activeMessages.map((m) => deleteDoc(doc(db, 'direct_messages', m.id))));
      setSelectedUid('');
      setSearchParams({});
      toast.success('Conversation cleared');
    } catch (err) {
      toast.error('Could not delete conversation');
    }
  };

  const directoryCandidates = allUsers.filter(
    (u) =>
      u.uid !== profile.uid &&
      (!userSearch.trim() || u.displayName.toLowerCase().includes(userSearch.toLowerCase()))
  );

  return (
    <div className={`flex ${compact ? 'h-full' : 'h-[640px]'} border border-border rounded-xl overflow-hidden bg-card/80`}>
      {/* Left Conversation List */}
      <div className="w-72 border-r border-border flex flex-col shrink-0 bg-background/60">
        <div className="p-3.5 border-b border-border flex items-center justify-between gap-2">
          <span className="font-tech text-xs uppercase tracking-widest text-primary">Direct Messages</span>
          <button
            onClick={() => setShowNewPicker((v) => !v)}
            className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-primary hover:border-primary/50"
            title="Start new conversation"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {showNewPicker && (
          <div className="p-3 border-b border-border bg-secondary/50 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Find creator..."
                className="w-full pl-8 pr-2 py-1.5 rounded-lg bg-background border border-border text-xs"
              />
            </div>
            <div className="max-h-40 overflow-y-auto space-y-1">
              {directoryCandidates.map((u) => (
                <button
                  key={u.uid}
                  onClick={() => {
                    setSelectedUid(u.uid);
                    setSearchParams({ to: u.uid });
                    setShowNewPicker(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs hover:bg-primary/10 transition-colors"
                >
                  <OnlineDot online={presenceMap[u.uid]} />
                  <span className="truncate font-medium">{u.displayName}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          {conversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              <Mail className="w-7 h-7 mx-auto mb-2 opacity-30" />
              No conversations yet. Click + to message a creator.
            </div>
          ) : (
            conversations.map((c) => (
              <button
                key={c.uid}
                onClick={() => {
                  setSelectedUid(c.uid);
                  setSearchParams({ to: c.uid });
                }}
                className={`w-full text-left p-3.5 border-b border-border/60 hover:bg-secondary/60 transition-colors flex items-center gap-3 ${
                  selectedUid === c.uid ? 'bg-primary/10' : ''
                }`}
              >
                <div className="relative w-9 h-9 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-sm shrink-0">
                  {c.name.charAt(0).toUpperCase()}
                  <OnlineDot online={presenceMap[c.uid]} className="absolute -bottom-0.5 -right-0.5 ring-2 ring-background" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium truncate">{c.name}</p>
                    {c.unread > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold tabular-nums">
                        {c.unread}
                      </span>
                    )}
                  </div>
                  {c.lastMsg && (
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{c.lastMsg.content}</p>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right Chat Thread */}
      <div className="flex-1 flex flex-col min-w-0">
        {activePartner ? (
          <>
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <OnlineDot online={presenceMap[activePartner.uid]} />
                <h3 className="font-semibold text-sm truncate">{activePartner.name}</h3>
              </div>
              {activeMessages.length > 0 && (
                <button
                  onClick={deleteConversation}
                  className="text-xs text-muted-foreground hover:text-destructive flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear Thread
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {Object.entries(groupedByDay).map(([day, dayMsgs]) => (
                <div key={day}>
                  <div className="flex items-center gap-3 my-3">
                    <div className="flex-1 h-px bg-border" />
                    <span className="text-[11px] text-muted-foreground">{formatDateET(dayMsgs[0].createdAt)}</span>
                    <div className="flex-1 h-px bg-border" />
                  </div>
                  <div className="space-y-3">
                    {dayMsgs.map((msg) => {
                      const isOwn = msg.senderUid === profile.uid;
                      return (
                        <div key={msg.id} className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'} group`}>
                          <div className="flex items-baseline gap-2 mb-1 text-[11px] text-muted-foreground">
                            <span className="font-medium text-foreground">{isOwn ? 'You' : msg.senderName}</span>
                            <span>{formatTimeET(msg.createdAt)}</span>
                            {msg.edited && <span className="italic opacity-60">(edited)</span>}
                          </div>

                          {msg.replyToContent && (
                            <div className="mb-1 px-3 py-1.5 rounded-lg border border-primary/25 bg-primary/5 text-xs text-muted-foreground max-w-xs">
                              <p className="font-medium text-primary mb-0.5">{msg.replyToAuthor}</p>
                              <p className="line-clamp-2">{msg.replyToContent}</p>
                            </div>
                          )}

                          {editingId === msg.id ? (
                            <div className="flex items-center gap-2 max-w-md w-full">
                              <input
                                value={editText}
                                onChange={(e) => setEditText(e.target.value)}
                                className="flex-1 px-3 py-1.5 rounded-lg bg-secondary border border-border text-sm"
                              />
                              <button onClick={() => saveEdit(msg.id)} className="p-1.5 rounded bg-primary text-primary-foreground">
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => setEditingId(null)} className="p-1.5 rounded bg-secondary text-muted-foreground">
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 max-w-[80%]">
                              <div
                                className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                                  isOwn
                                    ? 'bg-primary text-primary-foreground rounded-tr-sm'
                                    : 'bg-secondary border border-border text-foreground rounded-tl-sm'
                                }`}
                              >
                                {renderMessageRichText(msg.content)}
                              </div>
                              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button
                                  onClick={() => setReplyTo(msg)}
                                  className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
                                  title="Quote reply"
                                >
                                  <Reply className="w-3.5 h-3.5" />
                                </button>
                                {isOwn && (
                                  <>
                                    <button
                                      onClick={() => {
                                        setEditingId(msg.id);
                                        setEditText(msg.content);
                                      }}
                                      className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
                                      title="Edit"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => deleteMessage(msg.id)}
                                      className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
                                      title="Delete"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              {typingUsers.length > 0 && (
                <p className="text-xs text-primary italic">
                  {typingUsers.map((t) => t.userName).join(', ')} typing...
                </p>
              )}
              <div ref={bottomRef} />
            </div>

            <div className="p-3.5 border-t border-border space-y-2 shrink-0">
              {replyTo && (
                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/25 text-xs">
                  <span className="truncate text-muted-foreground">
                    Replying to <strong className="text-primary">{replyTo.senderName}</strong>: {replyTo.content}
                  </span>
                  <button onClick={() => setReplyTo(null)} className="text-muted-foreground hover:text-foreground">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div className="flex gap-2">
                <input
                  value={text}
                  onChange={(e) => handleTyping(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder={`Message ${activePartner.name}...`}
                  className="flex-1 px-3.5 py-2 rounded-lg bg-secondary border border-border text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <button
                  onClick={handleSend}
                  disabled={!text.trim()}
                  className="px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40 transition-opacity"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground p-8 text-center">
            <Mail className="w-10 h-10 mb-3 opacity-25" />
            <p className="font-display text-2xl tracking-wide text-foreground">Select Or Start A Conversation</p>
            <p className="text-xs mt-1">Choose a thread on the left or click + to message any creator.</p>
          </div>
        )}
      </div>
    </div>
  );
}
