import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';

export interface User {
  id: string;
  username: string;
  displayName: string;
  role: 'STUDENT' | 'TEACHER' | 'ADMIN';
  pythonLevel: number;
}

interface AuthValue {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<User>;
  register: (payload: { username: string; password: string; displayName?: string; inviteCode?: string; teacherCode?: string }) => Promise<User>;
  logout: () => Promise<void>;
  patch: (payload: { displayName?: string; pythonLevel?: number }) => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api<{ user: User }>('/auth/me')
      .then((res) => {
        if (alive) setUser(res.user);
      })
      .catch(() => {
        if (alive) setUser(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const res = await api<{ user: User }>('/auth/login', { method: 'POST', body: { username, password } });
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (payload: { username: string; password: string; displayName?: string; inviteCode?: string; teacherCode?: string }) => {
    const res = await api<{ user: User }>('/auth/register', { method: 'POST', body: payload });
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
  }, []);

  const patch = useCallback(async (payload: { displayName?: string; pythonLevel?: number }) => {
    const res = await api<{ user: User }>('/auth/me', { method: 'PATCH', body: payload });
    setUser(res.user);
  }, []);

  const value = useMemo<AuthValue>(() => ({ user, loading, login, register, logout, patch }), [user, loading, login, register, logout, patch]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('AuthProvider missing');
  return ctx;
}
