import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/src/lib/AuthContext';
import DirectMessagesPanel from '@/src/components/messaging/DirectMessagesPanel';

export default function Messages() {
  const { isAuthenticated, openAuthModal } = useAuth();

  if (!isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-display text-4xl">Sign In To View Messages</h1>
        <button onClick={openAuthModal} className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-tech text-xs font-bold uppercase tracking-widest">
          Sign In / Create Account
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-5">
        <ArrowLeft className="w-4 h-4" /> Dashboard
      </Link>
      <div className="mb-6">
        <div className="eyebrow mb-2">Inbox</div>
        <h1 className="font-display text-4xl tracking-wide">Messages</h1>
      </div>
      <DirectMessagesPanel />
    </div>
  );
}
