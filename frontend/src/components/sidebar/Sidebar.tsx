'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  MessageSquare,
  QrCode,
  Settings,
  Shield,
  LogOut,
  Building2,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useSocket } from '@/contexts/SocketContext';
import { DefaultContactAvatar } from '@/components/ui/DefaultContactAvatar';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  adminOnly?: boolean;
}

const navItems: NavItem[] = [
  { href: '/', label: 'Atendimentos', icon: MessageSquare },
  { href: '/whatsapp', label: 'Conexão WhatsApp', icon: QrCode },
  { href: '/admin', label: 'Administração', icon: Shield, adminOnly: true },
  { href: '/settings', label: 'Configurações', icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { connected } = useSocket();

  const visibleItems = navItems.filter(
    (item) => !item.adminOnly || user?.perfil === 'ADMIN'
  );

  return (
    <>
      {/* Sidebar fixa compacta */}
      <aside className="hidden md:flex w-16 shrink-0 flex-col items-center justify-between border-r border-[#E5E7EB] bg-white py-3.5 select-none z-20">
        <div className="flex flex-col items-center gap-4">
          <Link
            href="/"
            title="Guarantã Connect"
            className="group relative flex h-9 w-9 items-center justify-center rounded-lg bg-[#1D4ED8] text-white transition hover:bg-[#1E40AF]"
          >
            <Building2 className="h-4 w-4" />
            <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-md bg-[#1F2937] px-2.5 py-1 text-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
              Guarantã Connect
            </span>
          </Link>

          <div className="h-px w-7 bg-[#E5E7EB]" />

          <nav className="flex flex-col items-center gap-1.5">
            {visibleItems.map((item) => {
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
                  className={`group relative flex h-10 w-10 items-center justify-center rounded-lg transition ${
                    isActive
                      ? 'bg-[#EFF6FF] text-[#2563EB]'
                      : 'text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#1F2937]'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-md bg-[#1F2937] px-2.5 py-1 text-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-3">
          <div
            title={connected ? 'Tempo real conectado' : 'Reconectando'}
            className="flex items-center justify-center"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
          </div>

          {user && (
            <div
              title={`${user.nome} (@${user.username})`}
              className="group relative"
            >
              <DefaultContactAvatar size="sm" />
              <span className="pointer-events-none absolute left-14 top-1/2 -translate-y-1/2 z-50 whitespace-nowrap rounded-md bg-[#1F2937] px-2.5 py-1.5 text-xs text-white opacity-0 transition group-hover:opacity-100">
                <span className="block font-medium">{user.nome}</span>
                <span className="block text-[10px] text-gray-300">
                  @{user.username} • {user.perfil}
                </span>
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => void logout()}
            title="Sair"
            className="group relative flex h-9 w-9 items-center justify-center rounded-lg text-[#6B7280] transition hover:bg-red-50 hover:text-red-600"
          >
            <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />
            <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-md bg-[#1F2937] px-2.5 py-1 text-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
              Sair
            </span>
          </button>
        </div>
      </aside>

      {/* Navegação inferior móvel */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex h-14 items-center justify-around border-t border-[#E5E7EB] bg-white px-2 md:hidden">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === '/'
              ? pathname === '/'
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                isActive ? 'text-[#2563EB]' : 'text-[#6B7280]'
              }`}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
              <span>{item.label.split(' ')[0]}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => void logout()}
          className="flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1 text-[11px] font-medium text-[#6B7280] hover:text-red-600"
        >
          <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />
          <span>Sair</span>
        </button>
      </nav>
    </>
  );
}
