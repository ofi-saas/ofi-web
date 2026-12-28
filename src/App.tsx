import { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useStore } from './store/useStore';
import { supabase } from './lib/supabase';
import { Loader2 } from 'lucide-react';
import Auth from './views/Auth';
import Onboarding from './views/Onboarding';
import CommandCenter from './views/CommandCenter';

function App() {
  const { user, setUser, hasOnboarded, setBusinessContext, loadWorkspaceFromCloud, flushWorkspaceSync } = useStore();
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Verificar sesión activa
    supabase.auth.getSession().then(({ data: { session } }) => {
      handleSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      handleSession(session);
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushWorkspaceSync();
      }
    };
    const handlePageHide = () => {
      flushWorkspaceSync();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      subscription.unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  const handleSession = async (session: any) => {
    if (session?.user) {
      setUser(session.user);
      // Sincronizar Workspace desde Supabase en paralelo
      void loadWorkspaceFromCloud(session.user.id);
      // Buscar si el usuario ya tiene un contexto guardado
      const { data } = await supabase
        .from('business_contexts')
        .select('*')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (data) {
        setBusinessContext({
          whatWeDo: data.what_we_do,
          whatWeSell: data.what_we_sell,
          targetCustomers: data.target_customers,
          revenueModel: data.revenue_model,
          currentSituation: data.current_situation,
          mainProblems: data.main_problems,
          goals: data.goals,
          website: data.website
        });
      }
    } else {
      setUser(null);
    }
    setIsLoading(false);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fafafa]">
        <Loader2 className="w-8 h-8 text-gray-900 animate-spin" />
      </div>
    );
  }

  return (
    <Router>
      <Routes>
        <Route 
          path="/" 
          element={
            !user ? <Auth /> : (hasOnboarded ? <Navigate to="/dashboard" /> : <Onboarding />)
          } 
        />
        <Route 
          path="/dashboard" 
          element={
            !user ? <Navigate to="/" /> : (hasOnboarded ? <CommandCenter /> : <Navigate to="/" />)
          } 
        />
      </Routes>
    </Router>
  );
}

export default App;
