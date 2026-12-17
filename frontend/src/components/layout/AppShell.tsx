'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, ServerOff, RefreshCw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Sidebar } from '@/components/sidebar/Sidebar';
import { MessageNotifier } from '@/components/notifications/MessageNotifier';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, backendOffline, refreshSession } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user && !backendOffline) {
      router.replace('/login');
    }
  }, [loading, user, backendOffline, router]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
          <p className="text-sm text-slate-500">Carregando Guarantã Connect...</p>
        </div>
      </div>
    );
  }

  if (backendOffline) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <ServerOff className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            Servidor indisponível no momento
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Não foi possível estabelecer comunicação com o backend do Guarantã Connect.
            Verifique se o serviço está em execução e tente novamente.
          </p>
          <button
            type="button"
            onClick={() => void refreshSession()}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            <RefreshCw className="h-4 w-4" />
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50">
      <MessageNotifier />
      <Sidebar />
      <main className="flex min-w-0 flex-1 overflow-hidden pb-14 md:pb-0">
        {children}
      </main>
    </div>
  );
}
