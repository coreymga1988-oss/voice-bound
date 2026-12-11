import { useState, useEffect, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Calendar, Globe, MessageSquare, Star, Loader2, Send } from 'lucide-react';
import { addDoc, collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, where } from 'firebase/firestore';
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import { formatShortDateET } from '@/src/lib/dateUtils';
import { clampStr } from '@/src/lib/validation';
import type { PublicProfile, Recommendation } from '@/src/types/models';

export default function Profile() {
  const { id = '' } = useParams();
  const { profile: me, isAuthenticated } = useAuth();
  const [creator, setCreator] = useState<PublicProfile | null>(null);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'profile' | 'recommendations'>('profile');

  const [rating, setRating] = useState(5);
  const [recContent, setRecContent] = useState('');
  const [recProject, setRecProject] = useState('');
  const [submittingRec, setSubmittingRec] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [profSnap, recsSnap] = await Promise.all([
        getDoc(doc(db, 'public_profiles', id)),
        getDocs(
          query(
            collection(db, 'recommendations'),
            where('targetUid', '==', id),
            orderBy('createdAt', 'desc'),
            limit(25)
          )
        ),
      ]);
      setCreator(profSnap.exists() ? { id: profSnap.id, ...(profSnap.data() as Omit<PublicProfile, 'id'>) } : null);
      setRecommendations(recsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Recommendation, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `public_profiles/${id}`);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const submitRecommendation = async () => {
    if (!me || !creator || !recContent.trim()) return;
    setSubmittingRec(true);
    try {
      await addDoc(collection(db, 'recommendations'), {
        targetUid: creator.uid,
        authorUid: me.uid,
        authorName: clampStr(me.displayName, 100),
        authorAvatar: clampStr(me.avatarUrl || '', 500),
        rating,
        content: clampStr(recContent, 1500),
        projectName: clampStr(recProject, 140),
        createdAt: serverTimestamp(),
      });
      setRecContent('');
      setRecProject('');
      toast.success('Recommendation posted!');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to post recommendation');
    } finally {
      setSubmittingRec(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!creator) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl">Creator Not Found</h1>
        <Link to="/talent" className="text-primary hover:underline text-sm inline-block">
          Back to talent directory
        </Link>
      </div>
    );
  }

  const isOwn = me?.uid === creator.uid;
  const displayName = creator.displayName || 'Creator';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <Link to="/talent" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-6">
        <ArrowLeft className="w-4 h-4" /> Back to talent
      </Link>

      <div className="relative rounded-2xl overflow-hidden h-44 sm:h-56 border border-border bg-gradient-to-br from-primary/20 via-card to-background mb-16">
        {creator.coverImageUrl && (
          <img src={creator.coverImageUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
        )}
      </div>

      <div className="-mt-28 px-4 sm:px-6 relative z-10">
        <div className="flex flex-col sm:flex-row sm:items-end gap-5">
          <div className="w-28 h-28 rounded-2xl border-4 border-background bg-gradient-to-br from-primary to-accent flex items-center justify-center text-primary-foreground font-display text-5xl overflow-hidden shadow-xl">
            {creator.avatarUrl ? (
              <img src={creator.avatarUrl} alt={displayName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            ) : (
              displayName.charAt(0).toUpperCase()
            )}
          </div>
          <div className="flex-1">
            <h1 className="font-display text-3xl sm:text-4xl tracking-wide">{displayName}</h1>
            <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-muted-foreground">
              {creator.preferredCreditName && creator.preferredCreditName !== displayName && (
                <span>Credit: <strong className="text-foreground">{creator.preferredCreditName}</strong></span>
              )}
              {creator.location && (
                <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-primary" /> {creator.location}</span>
              )}
              {Boolean(creator.createdAt) && (
                <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Joined {formatShortDateET(creator.createdAt)}</span>
              )}
              <span className={creator.isAvailable ? 'text-primary font-medium' : 'text-muted-foreground'}>
                {creator.isAvailable ? 'Available for work' : 'Currently booked'}
              </span>
            </div>
          </div>

          <div className="flex gap-2">
            {isOwn ? (
              <Link
                to="/profile/edit"
                className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:border-primary/50 hover:text-primary transition-colors whitespace-nowrap"
              >
                Edit Profile
              </Link>
            ) : (
              <Link
                to={`/messages?to=${creator.uid}`}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-wider hover:opacity-90 whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4" /> Message
              </Link>
            )}
          </div>
        </div>

        <div className="flex gap-6 mt-5 text-sm tabular-nums text-muted-foreground">
          <span><strong className="text-foreground">{creator.submissionsCount || 0}</strong> Auditions</span>
          <span><strong className="text-foreground">{creator.projectsCount || 0}</strong> Projects</span>
          <span><strong className="text-foreground">{recommendations.length}</strong> Recommendations</span>
        </div>
      </div>

      <div className="flex gap-2 mt-8 border-b border-border">
        <button
          onClick={() => setActiveTab('profile')}
          className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'profile' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          Overview & Demo Reel
        </button>
        <button
          onClick={() => setActiveTab('recommendations')}
          className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors tabular-nums ${
            activeTab === 'recommendations' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          Recommendations ({recommendations.length})
        </button>
      </div>

      <div className="grid lg:grid-cols-3 gap-8 mt-8">
        <div className="lg:col-span-2 space-y-6">
          {activeTab === 'profile' ? (
            <>
              {creator.demoReelUrl && (
                <div className="neon-card p-5">
                  <p className="font-tech text-[0.65rem] uppercase tracking-[0.2em] text-primary mb-3">Demo Reel</p>
                  <audio controls className="w-full">
                    <source src={creator.demoReelUrl} />
                  </audio>
                </div>
              )}
              {creator.bio && (
                <div className="neon-card p-6">
                  <h2 className="font-display text-2xl tracking-wide mb-2">About</h2>
                  <p className="text-sm sm:text-base text-muted-foreground whitespace-pre-wrap leading-relaxed">{creator.bio}</p>
                </div>
              )}
              {creator.pricingInfo && (
                <div className="neon-card p-6">
                  <h2 className="font-display text-2xl tracking-wide mb-2">Rates & Pricing</h2>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{creator.pricingInfo}</p>
                </div>
              )}
              {creator.lookingFor && (
                <div className="neon-card p-6">
                  <h2 className="font-display text-2xl tracking-wide mb-2">Looking For</h2>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{creator.lookingFor}</p>
                </div>
              )}
              {!creator.bio && !creator.demoReelUrl && !creator.pricingInfo && !creator.lookingFor && (
                <div className="neon-card p-8 text-center text-sm text-muted-foreground">
                  This creator hasn’t added bio details yet.
                </div>
              )}
            </>
          ) : (
            <div className="space-y-5">
              {isAuthenticated && !isOwn && (
                <div className="neon-card p-5 space-y-3">
                  <h3 className="font-tech text-xs uppercase tracking-widest text-primary">Leave a Recommendation</h3>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button key={s} onClick={() => setRating(s)} type="button" className="p-0.5">
                        <Star className={`w-5 h-5 ${s <= rating ? 'text-primary fill-primary' : 'text-muted-foreground'}`} />
                      </button>
                    ))}
                  </div>
                  <input
                    value={recProject}
                    onChange={(e) => setRecProject(e.target.value)}
                    placeholder="Project worked on together (optional)"
                    className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm"
                  />
                  <textarea
                    value={recContent}
                    onChange={(e) => setRecContent(e.target.value)}
                    rows={3}
                    placeholder="Share your experience working with this creator..."
                    className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm resize-none"
                  />
                  <button
                    onClick={submitRecommendation}
                    disabled={submittingRec || !recContent.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-wider disabled:opacity-50"
                  >
                    {submittingRec ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    Post Recommendation
                  </button>
                </div>
              )}

              {recommendations.length === 0 ? (
                <div className="neon-card p-8 text-center text-sm text-muted-foreground">
                  No recommendations yet.
                </div>
              ) : (
                recommendations.map((rec) => (
                  <div key={rec.id} className="neon-card p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-sm overflow-hidden">
                          {rec.authorAvatar ? (
                            <img src={rec.authorAvatar} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                          ) : (
                            rec.authorName.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-medium">{rec.authorName}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatShortDateET(rec.createdAt)}
                            {rec.projectName ? ` · ${rec.projectName}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star key={s} className={`w-3.5 h-3.5 ${s <= rec.rating ? 'text-primary fill-primary' : 'text-muted'}`} />
                        ))}
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">{rec.content}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <aside className="space-y-4">
          {(creator.voiceTags || []).length > 0 && (
            <div className="neon-card p-5">
              <h3 className="font-tech text-[0.65rem] uppercase tracking-[0.2em] text-primary mb-2">Voice Tags</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{(creator.voiceTags || []).join(' · ')}</p>
            </div>
          )}
          {(creator.skills || []).length > 0 && (
            <div className="neon-card p-5">
              <h3 className="font-tech text-[0.65rem] uppercase tracking-[0.2em] text-primary mb-2">Skills</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{(creator.skills || []).join(' · ')}</p>
            </div>
          )}
          {(creator.equipment || []).length > 0 && (
            <div className="neon-card p-5">
              <h3 className="font-tech text-[0.65rem] uppercase tracking-[0.2em] text-primary mb-2">Studio Gear</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{(creator.equipment || []).join(' · ')}</p>
            </div>
          )}
          {(creator.website || creator.resumeWebsite) && (
            <div className="neon-card p-5 space-y-2">
              <h3 className="font-tech text-[0.65rem] uppercase tracking-[0.2em] text-primary">Links</h3>
              {creator.website && (
                <a href={creator.website} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline flex items-center gap-1.5 break-all">
                  <Globe className="w-3.5 h-3.5 shrink-0" /> {creator.website}
                </a>
              )}
              {creator.resumeWebsite && (
                <a href={creator.resumeWebsite} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline flex items-center gap-1.5 break-all">
                  <Globe className="w-3.5 h-3.5 shrink-0" /> {creator.resumeWebsite}
                </a>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
