import { Link, Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Logo from '../Logo';

export default function AppLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-border bg-background/80 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <Logo height={30} to="/" subtitle="INTERNATIONAL MEDIA" />
            <p className="text-xs text-muted-foreground max-w-sm">
              Official casting calls, creative talent directory, and voice production workspace.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-muted-foreground">
            <Link to="/projects" className="hover:text-primary transition-colors">Casting Calls</Link>
            <Link to="/talent" className="hover:text-primary transition-colors">Talent</Link>
            <Link to="/studio" className="hover:text-primary transition-colors">Voice Studio</Link>
            <Link to="/dashboard" className="hover:text-primary transition-colors">Dashboard</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
