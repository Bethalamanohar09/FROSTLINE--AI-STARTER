import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { authMode, hasLocalDevelopmentSession, readCurrentCognitoUser, signOutCurrentUser, startLocalDevelopmentSession, type FrostlineUser } from '../lib/authClient';

type AuthContextValue = {
  mode: typeof authMode;
  user: FrostlineUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  enterLocalDevelopment: () => void;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<FrostlineUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    if (authMode === 'development') {
      setUser(hasLocalDevelopmentSession() ? { id: 'local-demo-user', name: 'Local Development User', email: 'local-demo@invalid', groups: [], isDevelopmentUser: true } : null);
    } else if (authMode === 'cognito') {
      setUser(await readCurrentCognitoUser());
    } else {
      setUser(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const enterLocalDevelopment = () => {
    setUser(startLocalDevelopmentSession());
  };

  const signOut = async () => {
    await signOutCurrentUser();
    setUser(null);
  };

  const value = useMemo(() => ({ mode: authMode, user, loading, refresh, enterLocalDevelopment, signOut }), [user, loading, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
