import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Megaphone,
  FolderKanban,
  MessageSquare,
  Mail,
  Bell,
  Tv,
  Users,
  UserPlus,
  User,
  LogOut,
  ArrowLeft,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '@/src/lib/firebase';
import { useAuth } from '@/src/lib/AuthContext';
import Logo from '@/src/components/Logo';
import { usePresenceHeartbeat } from '@/src/components/studio/OnlineIndicator';
import { cn } from '@/src/lib/utils';

export default function StudioLayout() {
  const {
    authReady,
    isAuthenticated,
    profile,
    isAdmin,
    isBanned,
    banReason,
    openAuthModal,
    logout,
  } = useAuth();
  const location = useLocation();
  const [unreadNotifs, setUnreadNotifs] = useState(0);

  usePresenceHeartbeat(profile?.uid, profile?.displayName);

  useEffect(() => {
    if (!profile?.uid) {
      setUnreadNotifs(0);
      return;
    }
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', profile.uid),
      where('read', '==', false),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => setUnreadNotifs(snap.size),
      () => setUnreadNotifs(0)
    );
    return unsub;
  }, [profile?.uid]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAuthenticated || !profile) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="flex justify-center">
            <Logo height={40} to="/" subtitle="VOICE STUDIO" />
          </div>
          <div className="neon-card p-8 space-y-4">
            <span className="eyebrow justify-center">Internal Workspace</span>
            <h1 className="font-display text-4xl tracking-wide">Sign In To Voice Studio</h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Access studio announcements, cast line trackers, team chat, direct messages, and live premiere screenings.
            </p>
            <button
              onClick={openAuthModal}
              className="w-full py-3 px-4 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-widest hover:opacity-90 transition-opacity"
            >
              Sign In / Create Account
            </button>
            <Link to="/" className="block text-xs text-muted-foreground hover:text-primary pt-2">
              ← Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (isBanned) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <div className="max-w-md w-full neon-card p-8 text-center space-y-4 border-destructive/40">
          <ShieldAlert className="w-10 h-10 text-destructive mx-auto" />
          <h1 className="font-display text-3xl text-destructive">Studio Access Suspended</h1>
          <p className="text-sm text-muted-foreground">{banReason || 'Your studio access has been revoked by an administrator.'}</p>
          <div className="flex justify-center gap-3 pt-2">
            <Link to="/" className="px-4 py-2 rounded-lg border border-border text-xs">
              Back Home
            </Link>
            <button onClick={logout} className="px-4 py-2 rounded-lg bg-destructive text-destructive-foreground text-xs font-medium">
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  type StudioNavItem = {
    to: string;
    label: string;
    icon: typeof Megaphone;
    end?: boolean;
    badge?: number;
  };

  const navItems: StudioNavItem[] = [
    { to: '/studio', label: 'Announcements', icon: Megaphone, end: true },
    { to: '/studio/projects', label: 'Projects', icon: FolderKanban },
    { to: '/studio/chat', label: 'Studio Chat', icon: MessageSquare },
    { to: '/studio/dms', label: 'Direct Messages', icon: Mail },
    { to: '/studio/notifications', label: 'Notifications', icon: Bell, badge: unreadNotifs },
    { to: '/studio/premiere', label: 'Premiere', icon: Tv },
  ];

  const adminItems: StudioNavItem[] = isAdmin
    ? [
        { to: '/studio/users', label: 'Users', icon: Users },
        { to: '/studio/invite', label: 'Invite Talent', icon: UserPlus },
      ]
    : [];

  return (
    <div className="h-screen bg-background text-foreground flex flex-col md:flex-row overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 border-r border-border bg-card/70 backdrop-blur-xl shrink-0">
        <div className="px-5 py-5 border-b border-border space-y-3">
          <Logo height={34} to="/studio" subtitle="VOICE STUDIO" />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-[11px] font-tech uppercase tracking-wider text-muted-foreground hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-3 h-3" /> Back to Home
          </Link>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                )
              }
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="flex-1 truncate">{item.label}</span>
              {item.badge && item.badge > 0 ? (
                <span className="px-1.5 py-0.5 rounded-full bg-accent text-accent-foreground text-[10px] font-bold tabular-nums">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              ) : null}
            </NavLink>
          ))}

          {adminItems.length > 0 && (
            <div className="pt-4 mt-4 border-t border-border space-y-1">
              <p className="px-3.5 pb-1 font-tech text-[0.6rem] uppercase tracking-[0.2em] text-muted-foreground">
                Administration
              </p>
              {adminItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all',
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                    )
                  }
                >
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-border space-y-1">
          <Link
            to="/studio/profile"
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors',
              location.pathname === '/studio/profile' ? 'bg-secondary text-foreground' : 'hover:bg-secondary'
            )}
          >
            <div className="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs overflow-hidden shrink-0">
              {profile.avatarUrl ? (
                <img src={profile.avatarUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              ) : (
                profile.displayName.charAt(0).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold truncate">{profile.displayName}</p>
              <p className="text-[11px] text-primary capitalize">{profile.role}</p>
            </div>
            <User className="w-3.5 h-3.5 text-muted-foreground" />
          </Link>
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Header + Scrollable Tabs */}
      <div className="md:hidden border-b border-border bg-card px-4 py-3 flex items-center justify-between gap-2 shrink-0">
        <Logo height={30} to="/studio" subtitle="VOICE STUDIO" />
        <div className="flex items-center gap-2">
          <Link to="/" className="px-2.5 py-1.5 rounded-lg border border-border text-xs text-muted-foreground whitespace-nowrap shrink-0">
            Back to Home
          </Link>
          <Link to="/studio/profile" className="p-1.5 rounded-lg bg-secondary">
            <User className="w-4 h-4 text-primary" />
          </Link>
        </div>
      </div>

      <div className="md:hidden border-b border-border bg-background px-2 py-1.5 flex items-center gap-1 overflow-x-auto shrink-0">
        {[...navItems, ...adminItems].map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0',
                isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
              )
            }
          >
            <item.icon className="w-3.5 h-3.5" />
            {item.label}
            {item.badge && item.badge > 0 ? (
              <span className="px-1.5 rounded-full bg-accent text-accent-foreground text-[10px] font-bold">
                {item.badge}
              </span>
            ) : null}
          </NavLink>
        ))}
      </div>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Outlet />
      </main>
    </div>
  );
}
