import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [suspended, setSuspended] = useState(false);

  async function loadProfile(userId) {
    if (!userId) {
      setProfile(null);
      return;
    }
    let { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (!data) {
      // Safety net: create the missing profile row, then read it again.
      await supabase.rpc('ensure_my_profile');
      ({ data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle());
    }
    if (data && data.is_active === false) {
      // Disabled accounts are signed out immediately, not just hidden.
      await supabase.auth.signOut();
      setProfile(null);
      setSuspended(true);
      return;
    }
    setSuspended(false);
    setProfile(data ?? null);
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session?.user?.id);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      setSession(newSession);
      await loadProfile(newSession?.user?.id);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const value = {
    session,
    profile,
    role: profile?.role ?? null,
    loading,
    suspended,
    signIn: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    signUp: (email, password, fullName) =>
      supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } }),
    signOut: () => supabase.auth.signOut(),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
