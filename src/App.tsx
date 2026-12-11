import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { AuthProvider } from '@/src/lib/AuthContext';
import AppLayout from '@/src/components/layout/AppLayout';
import AuthModal from '@/src/components/auth/AuthModal';
import EmailOtpModal from '@/src/components/auth/EmailOtpModal';

// Public & Marketplace Pages
import Home from '@/src/pages/Home';
import BrowseProjects from '@/src/pages/BrowseProjects';
import BrowseTalent from '@/src/pages/BrowseTalent';
import ProjectDetail from '@/src/pages/ProjectDetail';
import CreateProject from '@/src/pages/CreateProject';
import Profile from '@/src/pages/Profile';
import EditProfile from '@/src/pages/EditProfile';
import Dashboard from '@/src/pages/Dashboard';
import ProducerStudio from '@/src/pages/ProducerStudio';
import Messages from '@/src/pages/Messages';

// Integrated Voice Studio Workspace Pages
import StudioLayout from '@/src/pages/studio/StudioLayout';
import StudioAnnouncements from '@/src/pages/studio/StudioAnnouncements';
import StudioProjects from '@/src/pages/studio/StudioProjects';
import StudioProjectDetail from '@/src/pages/studio/StudioProjectDetail';
import StudioChat from '@/src/pages/studio/StudioChat';
import StudioDMs from '@/src/pages/studio/StudioDMs';
import StudioNotifications from '@/src/pages/studio/StudioNotifications';
import StudioPremiere from '@/src/pages/studio/StudioPremiere';
import StudioUsers from '@/src/pages/studio/StudioUsers';
import StudioInvite from '@/src/pages/studio/StudioInvite';
import StudioProfile from '@/src/pages/studio/StudioProfile';

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Marketplace & Producer Shell */}
            <Route element={<AppLayout />}>
              <Route path="/" element={<Home />} />
              <Route path="/projects" element={<BrowseProjects />} />
              <Route path="/projects/:id" element={<ProjectDetail />} />
              <Route path="/talent" element={<BrowseTalent />} />
              <Route path="/create-project" element={<CreateProject />} />
              <Route path="/profile/edit" element={<EditProfile />} />
              <Route path="/profile/:id" element={<Profile />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/producer/:id" element={<ProducerStudio />} />
              <Route path="/messages" element={<Messages />} />
            </Route>

            {/* Voice Studio Workspace */}
            <Route path="/studio" element={<StudioLayout />}>
              <Route index element={<StudioAnnouncements />} />
              <Route path="projects" element={<StudioProjects />} />
              <Route path="projects/:id" element={<StudioProjectDetail />} />
              <Route path="chat" element={<StudioChat />} />
              <Route path="dms" element={<StudioDMs />} />
              <Route path="notifications" element={<StudioNotifications />} />
              <Route path="premiere" element={<StudioPremiere />} />
              <Route path="users" element={<StudioUsers />} />
              <Route path="invite" element={<StudioInvite />} />
              <Route path="profile" element={<StudioProfile />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <AuthModal />
          <EmailOtpModal />
          <Toaster
            theme="dark"
            position="bottom-right"
            toastOptions={{
              style: {
                background: 'hsl(240 17% 7%)',
                border: '1px solid hsl(144 35% 16%)',
                color: 'hsl(48 23% 95%)',
              },
            }}
          />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
