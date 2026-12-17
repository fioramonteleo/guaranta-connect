'use client';

import React, { useEffect, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { toast } from 'sonner';
import { MessageSquare } from 'lucide-react';
import { useSocket } from '@/contexts/SocketContext';
import { Message } from '@/types';

interface IncomingMessagePayload {
  conversationId: string;
  contactName?: string;
  contactCategory?: string;
  message: Message;
}

/**
 * Mascara possíveis CPFs (com ou sem pontuação) na prévia de notificação
 * para proteger a privacidade (LGPD) em telas compartilhadas.
 */
function maskSensitivePreview(text: string): string {
  const masked = text
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '***.***.***-**')
    .replace(/\b\d{11}\b/g, '***********');
  return masked.length > 90 ? `${masked.slice(0, 87)}...` : masked;
}

function playNotificationChime() {
  try {
    if (typeof window === 'undefined') return;
    if (localStorage.getItem('gc_sound_muted') === 'true') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(780, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.17);
  } catch {
    // Ignora bloqueio de autoplay do navegador
  }
}

export function MessageNotifier() {
  const { socket } = useSocket();
  const router = useRouter();
  const pathname = usePathname();
  const seenMessageIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (payload: IncomingMessagePayload) => {
      const msg = payload?.message;
      if (!msg || msg.direcao !== 'INBOUND') return;

      // Evita duplicar notificação (evento chega na sala global e na sala da conversa)
      if (seenMessageIdsRef.current.has(msg.id)) return;
      seenMessageIdsRef.current.add(msg.id);
      if (seenMessageIdsRef.current.size > 200) {
        const first = seenMessageIdsRef.current.values().next().value;
        if (first) seenMessageIdsRef.current.delete(first);
      }

      const activeId =
        typeof window !== 'undefined'
          ? (window as unknown as { __gcActiveConversationId?: string | null })
              .__gcActiveConversationId
          : null;

      const isViewingSameConversation =
        pathname === '/' && activeId === payload.conversationId && !document.hidden;

      if (isViewingSameConversation) return;

      const sender = payload.contactName || 'Nova mensagem';
      const preview = maskSensitivePreview(msg.conteudo || '');

      playNotificationChime();

      // Notificação na tela com prévia e ação direta para abrir
      toast.custom(
        (t) => (
          <div className="flex w-[340px] items-start gap-3 rounded border border-[#d1d7db] bg-white p-3 shadow-md">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-white">
              <MessageSquare className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold text-[#111b21]">
                  {sender}
                </p>
                <span className="shrink-0 text-[10px] text-[#667781]">Agora</span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs text-[#54656f]">
                {preview}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    toast.dismiss(t);
                    if (pathname !== '/') {
                      router.push(`/?openConversation=${payload.conversationId}`);
                    } else {
                      window.dispatchEvent(
                        new CustomEvent('gc:open-conversation', {
                          detail: { conversationId: payload.conversationId },
                        })
                      );
                    }
                  }}
                  className="rounded bg-[#2563EB] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1D4ED8]"
                >
                  Abrir conversa
                </button>
                <button
                  type="button"
                  onClick={() => toast.dismiss(t)}
                  className="rounded px-2 py-1 text-[11px] text-[#667781] hover:bg-[#f0f2f5]"
                >
                  Dispensar
                </button>
              </div>
            </div>
          </div>
        ),
        { duration: 7000 }
      );

      // Notificação nativa do navegador quando a aba estiver em segundo plano
      if (
        typeof window !== 'undefined' &&
        document.hidden &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        const notif = new Notification(`Guarantã Connect — ${sender}`, {
          body: preview,
          tag: payload.conversationId,
        });
        notif.onclick = () => {
          window.focus();
          if (pathname !== '/') {
            router.push(`/?openConversation=${payload.conversationId}`);
          } else {
            window.dispatchEvent(
              new CustomEvent('gc:open-conversation', {
                detail: { conversationId: payload.conversationId },
              })
            );
          }
          notif.close();
        };
      }
    };

    socket.on('message:new', handleNewMessage);
    return () => {
      socket.off('message:new', handleNewMessage);
    };
  }, [socket, pathname, router]);

  return null;
}
