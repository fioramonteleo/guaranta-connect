'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, extractApiError } from '@/services/api';
import { AuthUser } from '@/types';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  backendOffline: boolean;
  login: (username: string, senha: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendOffline, setBackendOffline] = useState(false);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ user: AuthUser }>('/auth/me');
      setUser(res.data.user);
      setBackendOffline(false);
    } catch (err) {
      const msg = extractApiError(err);
      if (msg.includes('Não foi possível conectar ao servidor')) {
        setBackendOffline(true);
      } else {
        setBackendOffline(false);
      }
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (username: string, senha: string) => {
    const res = await api.post<{ user: AuthUser; token?: string }>('/auth/login', {
      username,
      senha,
    });
    if (res.data.token && typeof window !== 'undefined') {
      sessionStorage.setItem('gc_token', res.data.token);
    }
    setUser(res.data.user);
    setBackendOffline(false);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('gc_token');
      }
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, backendOffline, login, logout, refreshSession }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  return ctx;
}
