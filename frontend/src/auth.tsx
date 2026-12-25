import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import type { DevelopmentRole, User } from './types';

interface AuthValue {
  user: User | null;
  loading: boolean;
  devAuthEnabled: boolean;
  demoLoginAvailable: boolean;
  signIn(email: string, password: string): Promise<User>;
  signInDemo(email: string, password: string, role: DevelopmentRole): Promise<User>;
  signOut(): Promise<void>;
  switchDevelopmentRole(role: DevelopmentRole): Promise<User>;
}
const AuthContext = createContext<AuthValue | null>(null);
const offlineProfileKey = 'projectmitra:field-profile';
const developmentRoleKey = 'projectmitra:dev-role';
const developmentRoles: DevelopmentRole[] = ['GOVERNMENT_ADMIN', 'GOVERNMENT_OFFICER', 'GOVERNMENT_EMPLOYEE', 'CONTRACTOR', 'FIELD_ENGINEER', 'CITIZEN'];
let bootstrapDevelopmentRequest: { role?: DevelopmentRole; promise: Promise<User> } | undefined;

function bootstrapDevelopmentSession(role?: DevelopmentRole) {
  if (bootstrapDevelopmentRequest && bootstrapDevelopmentRequest.role === role) return bootstrapDevelopmentRequest.promise;
  const promise = api.devSession(role);
  bootstrapDevelopmentRequest = { role, promise };
  return promise;
}

function savedDevelopmentRole(): DevelopmentRole | undefined {
  try {
    const value = localStorage.getItem(developmentRoleKey);
    return developmentRoles.find(role => role === value);
  } catch {
    return undefined;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [devAuthEnabled, setDevAuthEnabled] = useState(false);
  const [demoLoginAvailable, setDemoLoginAvailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function initializeSession() {
      try {
        const config = await api.authConfig();
        if (!cancelled) setDemoLoginAvailable(config.demoLoginEnabled);
      } catch {
        if (!cancelled) setDemoLoginAvailable(false);
      }
      if (import.meta.env.DEV) {
        try {
          const profile = await bootstrapDevelopmentSession(savedDevelopmentRole());
          if (cancelled) return;
          setUser(profile);
          setDevAuthEnabled(true);
          try { localStorage.setItem(developmentRoleKey, profile.role as DevelopmentRole); } catch { /* Session cookie remains valid when storage is unavailable. */ }
          setLoading(false);
          return;
        } catch {
          // The backend only exposes this route when development auto-login is enabled.
        }
      }

      try {
        const profile = await api.me();
        if (cancelled) return;
        setUser(profile);
        if (profile.role === 'FIELD_ENGINEER') localStorage.setItem(offlineProfileKey, JSON.stringify(profile));
      } catch {
        if (cancelled) return;
        if (!navigator.onLine) {
          try {
            const raw = localStorage.getItem(offlineProfileKey);
            const profile = raw ? JSON.parse(raw) as User : null;
            if (profile?.role === 'FIELD_ENGINEER') setUser(profile);
          } catch {
            setUser(null);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void initializeSession();
    return () => { cancelled = true; };
  }, []);

  const value = useMemo<AuthValue>(() => ({
    user,
    loading,
    devAuthEnabled,
    demoLoginAvailable,
    async signIn(email, password) {
      const next = await api.login(email, password);
      setUser(next);
      setDevAuthEnabled(false);
      localStorage.removeItem(developmentRoleKey);
      if (next.role === 'FIELD_ENGINEER') localStorage.setItem(offlineProfileKey, JSON.stringify(next));
      else localStorage.removeItem(offlineProfileKey);
      return next;
    },
    async signInDemo(email, password, role) {
      const next = await api.devSession(role, email, password);
      setUser(next);
      const localDevelopmentSession = import.meta.env.DEV;
      setDevAuthEnabled(localDevelopmentSession);
      if (localDevelopmentSession) localStorage.setItem(developmentRoleKey, next.role as DevelopmentRole);
      localStorage.removeItem(offlineProfileKey);
      return next;
    },
    async switchDevelopmentRole(role) {
      if (!devAuthEnabled || !import.meta.env.DEV) throw new Error('Development role switching is not enabled.');
      const next = await api.devSession(role);
      setUser(next);
      localStorage.setItem(developmentRoleKey, next.role as DevelopmentRole);
      return next;
    },
    async signOut() {
      await api.logout().catch(() => undefined);
      localStorage.removeItem(offlineProfileKey);
      localStorage.removeItem(developmentRoleKey);
      setDevAuthEnabled(false);
      setUser(null);
    }
  }), [user, loading, devAuthEnabled, demoLoginAvailable]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used within AuthProvider');
  return value;
}
