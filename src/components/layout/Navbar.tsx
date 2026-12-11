import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  X,
  MessageSquare,
  User,
  Plus,
  LogOut,
  Clapperboard,
  LayoutDashboard,
  Bell,
  Settings,
} from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import Logo from '../Logo';
import { useAuth } from '@/src/lib/AuthContext';
import { db } from '@/src/lib/firebase';
import { cn } from '@/src/lib/utils';

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, profile, firebaseUser, openAuthModal, logout } = useAuth();

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !firebaseUser?.uid) {
      setUnreadNotifs(0);
      return;
    }
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', firebaseUser.uid),
      where('read', '==', false),
      limit(20)
    );
    const unsub = onSnapshot(
      q,
      (snap) => setUnreadNotifs(snap.size),
      () => setUnreadNotifs(0)
    );
    return unsub;
  }, [isAuthenticated, firebaseUser?.uid]);

  const displayName = profile?.displayName || firebaseUser?.displayName || 'Account';

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'font-tech text-[0.7rem] uppercase tracking-[0.14em] px-3 py-2 rounded-md transition-colors whitespace-nowrap shrink-0',
      isActive ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-primary'
    );

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/85 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <Logo height={36} to="/" subtitle="VOICE STUDIO" />

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-2">
          <NavLink to="/projects" className={navLinkClass}>
            Casting Calls
          </NavLink>
          <NavLink to="/talent" className={navLinkClass}>
            Talent
          </NavLink>
          {isAuthenticated && (
            <>
              <NavLink to="/create-project" className={navLinkClass}>
                Post Call
              </NavLink>
              <NavLink to="/dashboard" className={navLinkClass}>
                Dashboard
              </NavLink>
              <NavLink to="/studio" className={navLinkClass}>
                Voice Studio
              </NavLink>
            </>
          )}
        </nav>

        {/* Zone 3: Single primary action / Account control */}
        <div className="flex items-center gap-2 shrink-0">
          {isAuthenticated ? (
            <div className="hidden md:flex items-center gap-2">
              <Link
                to="/studio/notifications"
                className="relative p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-secondary transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifs > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadNotifs > 9 ? '9+' : unreadNotifs}
                  </span>
                )}
              </Link>
              <Link
                to="/messages"
                className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-secondary transition-colors"
                aria-label="Messages"
              >
                <MessageSquare className="w-4 h-4" />
              </Link>
              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen((o) => !o)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-card hover:border-primary/50 transition-colors whitespace-nowrap shrink-0"
                >
                  <div className="w-6 h-6 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center text-primary-foreground text-xs font-bold overflow-hidden">
                    {profile?.avatarUrl ? (
                      <img src={profile.avatarUrl} alt={displayName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      displayName.charAt(0).toUpperCase()
                    )}
                  </div>
                  <span className="text-xs font-medium max-w-[110px] truncate">{displayName}</span>
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl border border-border bg-card shadow-2xl py-1.5 z-50">
                    <div className="px-3.5 py-2 border-b border-border">
                      <p className="text-sm font-semibold truncate">{displayName}</p>
                      <p className="text-xs text-muted-foreground capitalize">{profile?.role || 'user'}</p>
                    </div>
                    <Link
                      to="/dashboard"
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-foreground hover:bg-secondary transition-colors"
                    >
                      <LayoutDashboard className="w-4 h-4 text-primary" /> Dashboard
                    </Link>
                    <Link
                      to={`/profile/${firebaseUser?.uid}`}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-foreground hover:bg-secondary transition-colors"
                    >
                      <User className="w-4 h-4 text-primary" /> Public Profile
                    </Link>
                    <Link
                      to="/dashboard?tab=account"
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-foreground hover:bg-secondary transition-colors"
                    >
                      <Settings className="w-4 h-4 text-primary" /> Manage Account
                    </Link>
                    <Link
                      to="/profile/edit"
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-foreground hover:bg-secondary transition-colors"
                    >
                      <User className="w-4 h-4 text-muted-foreground" /> Edit Profile
                    </Link>
                    <Link
                      to="/create-project"
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-foreground hover:bg-secondary transition-colors"
                    >
                      <Plus className="w-4 h-4 text-primary" /> Post Casting Call
                    </Link>
                    <Link
                      to="/studio"
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-foreground hover:bg-secondary transition-colors"
                    >
                      <Clapperboard className="w-4 h-4 text-primary" /> Voice Studio
                    </Link>
                    <div className="my-1 border-t border-border" />
                    <button
                      onClick={() => {
                        logout();
                        navigate('/');
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors"
                    >
                      <LogOut className="w-4 h-4" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <button
              onClick={openAuthModal}
              className="hidden md:inline-flex items-center px-4 py-2 rounded-lg bg-primary text-primary-foreground font-tech text-[0.7rem] font-bold uppercase tracking-[0.14em] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}

          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary"
            aria-label="Toggle navigation"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-border bg-card px-4 py-3 space-y-1">
          <Link to="/projects" className="block px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-secondary">
            Casting Calls
          </Link>
          <Link to="/talent" className="block px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-secondary">
            Talent Directory
          </Link>
          {isAuthenticated ? (
            <>
              <Link to="/create-project" className="block px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-secondary">
                Post Casting Call
              </Link>
              <Link to="/dashboard" className="block px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-secondary">
                Dashboard
              </Link>
              <Link to="/studio" className="block px-3 py-2.5 rounded-lg text-sm font-medium text-primary hover:bg-primary/10">
                Voice Studio
              </Link>
              <Link to="/messages" className="block px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-secondary">
                Messages
              </Link>
              <Link to="/dashboard?tab=account" className="block px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-secondary">
                Manage Account
              </Link>
              <Link to="/profile/edit" className="block px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-secondary">
                Edit Profile
              </Link>
              <button
                onClick={() => logout()}
                className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-destructive hover:bg-destructive/10"
              >
                Sign Out
              </button>
            </>
          ) : (
            <button
              onClick={openAuthModal}
              className="w-full mt-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-wider"
            >
              Sign In / Create Account
            </button>
          )}
        </div>
      )}
    </header>
  );
}
