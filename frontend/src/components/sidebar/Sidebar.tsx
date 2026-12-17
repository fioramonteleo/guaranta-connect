'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  MessageSquare,
  QrCode,
  Settings,
  LogOut,
  Building2,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useSocket } from '@/contexts/SocketContext';
import { getInitials } from '@/utils/formatters';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const navItems: NavItem[] = [
  { href: '/', label: 'Atendimentos', icon: MessageSquare },
  { href: '/whatsapp', label: 'Conexão WhatsApp', icon: QrCode },
  { href: '/settings', label: 'Configurações', icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { connected } = useSocket();

  return (
    <>
      {/* Sidebar fixa compacta para desktop/tablet */}
      <aside className="hidden md:flex w-16 shrink-0 flex-col items-center justify-between border-r border-slate-200 bg-white py-3 select-none z-20">
        <div className="flex flex-col items-center gap-4">
          {/* Logo institucional */}
          <Link
            href="/"
            title="Guarantã Connect — Município de Guarantã"
            className="group relative flex h-10 w-10 items-center justify-center rounded-xl bg-brand-700 text-white shadow-sm transition hover:bg-brand-800"
          >
            <Building2 className="h-5 w-5" />
            <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition group-hover:opacity-100">
              Guarantã Connect
            </span>
          </Link>

          <div className="h-px w-8 bg-slate-200" />

          {/* Navegação */}
          <nav className="flex flex-col items-center gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className={`group relative flex h-11 w-11 items-center justify-center rounded-xl transition ${
                    isActive
                      ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition group-hover:opacity-100">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Rodapé: status tempo real, usuário e sair */}
        <div className="flex flex-col items-center gap-3">
          <div
            title={connected ? 'Tempo real conectado' : 'Reconectando tempo real'}
            className="group relative flex items-center justify-center"
          >
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                connected ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
            <span className="pointer-events-none absolute left-10 z-50 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs text-white opacity-0 shadow-md transition group-hover:opacity-100">
              {connected ? 'Tempo real ativo' : 'Reconectando...'}
            </span>
          </div>

          {user && (
            <div
              title={`${user.nome} (${user.perfil})`}
              className="group relative flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800 ring-1 ring-brand-200"
            >
              {getInitials(user.nome)}
              <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-xs text-white opacity-0 shadow-md transition group-hover:opacity-100">
                <span className="block font-medium">{user.nome}</span>
                <span className="block text-[10px] text-slate-300">{user.email}</span>
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => void logout()}
            title="Sair do sistema"
            className="group relative flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-red-50 hover:text-red-600"
          >
            <LogOut className="h-5 w-5" />
            <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition group-hover:opacity-100">
              Sair
            </span>
          </button>

          <span className="text-[9px] font-semibold tracking-wider text-slate-400">
            GC
          </span>
        </div>
      </aside>

      {/* Navegação inferior para dispositivos móveis */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex h-14 items-center justify-around border-t border-slate-200 bg-white px-2 md:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === '/'
              ? pathname === '/'
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium ${
                isActive ? 'text-brand-700' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label.split(' ')[0]}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => void logout()}
          className="flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium text-slate-500 hover:text-red-600"
        >
          <LogOut className="h-5 w-5" />
          <span>Sair</span>
        </button>
      </nav>
    </>
  );
}
