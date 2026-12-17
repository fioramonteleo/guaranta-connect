'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  MessageSquare,
  QrCode,
  Settings,
  Shield,
  LogOut,
  Bell,
  BellOff,
} from 'lucide-react';
import { toast } from 'sonner';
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
  { href: '/whatsapp', label: 'Conexão WhatsApp', icon: QrCode, adminOnly: true },
  { href: '/admin', label: 'Usuários', icon: Shield, adminOnly: true },
  { href: '/settings', label: 'Configurações', icon: Settings, adminOnly: true },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const [soundMuted, setSoundMuted] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setSoundMuted(localStorage.getItem('gc_sound_muted') === 'true');
    }
  }, []);

  const toggleNotifications = async () => {
    const nextMuted = !soundMuted;
    setSoundMuted(nextMuted);
    if (typeof window !== 'undefined') {
      localStorage.setItem('gc_sound_muted', String(nextMuted));
      if (!nextMuted && 'Notification' in window && Notification.permission === 'default') {
        try {
          await Notification.requestPermission();
        } catch {
          // ignore
        }
      }
    }
    toast.info(nextMuted ? 'Som de notificações silenciado.' : 'Notificações ativadas.');
  };

  const visibleItems = navItems.filter(
    (item) => !item.adminOnly || user?.perfil === 'ADMIN'
  );

  return (
    <>
      <aside className="hidden md:flex w-14 shrink-0 flex-col items-center justify-between border-r border-[#d1d7db] bg-[#f0f2f5] py-3 select-none z-20">
        <div className="flex flex-col items-center gap-2">
          <nav className="flex flex-col items-center gap-1">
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
                  className={`group relative flex h-10 w-10 items-center justify-center rounded transition-colors ${
                    isActive
                      ? 'bg-[#d9e2ec] text-[#111b21]'
                      : 'text-[#54656f] hover:bg-[#e4e7ea] hover:text-[#111b21]'
                  }`}
                >
                  <Icon className="h-[19px] w-[19px]" strokeWidth={1.75} />
                  <span className="pointer-events-none absolute left-12 z-50 whitespace-nowrap rounded bg-[#111b21] px-2.5 py-1 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={() => void toggleNotifications()}
            title={soundMuted ? 'Ativar notificações' : 'Silenciar som de notificações'}
            className="group relative flex h-9 w-9 items-center justify-center rounded text-[#54656f] transition-colors hover:bg-[#e4e7ea] hover:text-[#111b21]"
          >
            {soundMuted ? (
              <BellOff className="h-[18px] w-[18px]" strokeWidth={1.75} />
            ) : (
              <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
            )}
            <span className="pointer-events-none absolute left-12 z-50 whitespace-nowrap rounded bg-[#111b21] px-2.5 py-1 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">
              {soundMuted ? 'Notificações silenciadas' : 'Notificações ativas'}
            </span>
          </button>

          <div
            title={connected ? 'Conectado' : 'Reconectando'}
            className="flex items-center justify-center"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? 'bg-emerald-600' : 'bg-amber-500'
              }`}
            />
          </div>

          {user && (
            <div title={`${user.nome} (@${user.username})`} className="group relative">
              <DefaultContactAvatar size="sm" />
              <span className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 z-50 whitespace-nowrap rounded bg-[#111b21] px-2.5 py-1.5 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">
                <span className="block font-medium">{user.nome}</span>
                <span className="block text-[10px] text-gray-300">
                  @{user.username}
                </span>
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => void logout()}
            title="Sair"
            className="group relative flex h-9 w-9 items-center justify-center rounded text-[#54656f] transition-colors hover:bg-[#e4e7ea] hover:text-red-700"
          >
            <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />
            <span className="pointer-events-none absolute left-12 z-50 whitespace-nowrap rounded bg-[#111b21] px-2.5 py-1 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">
              Sair
            </span>
          </button>
        </div>
      </aside>

      <nav className="fixed bottom-0 left-0 right-0 z-30 flex h-14 items-center justify-around border-t border-[#d1d7db] bg-[#f0f2f5] px-2 md:hidden">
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
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 text-[11px] font-medium ${
                isActive ? 'text-[#111b21]' : 'text-[#54656f]'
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
          className="flex flex-col items-center gap-0.5 px-2.5 py-1 text-[11px] font-medium text-[#54656f]"
        >
          <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />
          <span>Sair</span>
        </button>
      </nav>
    </>
  );
}
