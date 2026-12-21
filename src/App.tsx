import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { OnboardingModal } from './components/OnboardingModal';
import { DashboardView } from './components/DashboardView';
import { AdminView } from './components/AdminView';

function AppRouter() {
  const { authReady, user, profileLoading, needsOnboarding } = useAuth();
  const [view, setView] = useState<'dashboard' | 'admin'>('dashboard');
  const [refCode, setRefCode] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref) setRefCode(ref.toUpperCase().slice(0, 24));
  }, []);

  if (!authReady || (user && profileLoading)) {
    return (
      <div className="min-h-screen bg-[#0B0714] text-purple-100/80 flex flex-col items-center justify-center gap-4">
        <img
          src="/assets/aistudio/logo_lsp_final_aeaf2151.jpeg"
          alt="LSP Gamer"
          className="h-20 w-auto object-contain rounded-md"
        />
        <p className="text-sm font-medium tracking-wide text-amber-300">Cargando LSP Gamer...</p>
      </div>
    );
  }

  if (!user) {
    return <LandingPage />;
  }

  if (needsOnboarding) {
    return <OnboardingModal initialReferralCode={refCode} />;
  }

  if (view === 'admin') {
    return <AdminView onBackToDashboard={() => setView('dashboard')} />;
  }

  return <DashboardView onOpenAdmin={() => setView('admin')} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
