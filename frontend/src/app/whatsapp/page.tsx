'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import {
  Wifi,
  WifiOff,
  Loader2,
  RefreshCw,
  PlugZap,
  Unplug,
  CheckCircle2,
  AlertTriangle,
  Smartphone,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { whatsappApi, extractApiError } from '@/services/api';
import { useSocket } from '@/contexts/SocketContext';
import { useAuth } from '@/contexts/AuthContext';
import { WhatsAppConnectionState, WhatsAppStatus } from '@/types';
import { formatPhone } from '@/utils/formatters';

const STATE_INFO: Record<
  WhatsAppConnectionState,
  { label: string; badgeClass: string; description: string }
> = {
  DISCONNECTED: {
    label: 'Desconectado',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    description: 'Nenhuma sessão ativa no momento. Clique em Conectar para iniciar.',
  },
  INITIALIZING: {
    label: 'Inicializando conexão',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    description: 'Preparando cliente WhatsApp e verificando sessão local...',
  },
  WAITING_QR: {
    label: 'Aguardando leitura do QR Code',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    description: 'Abra o WhatsApp no celular institucional e escaneie o código abaixo.',
  },
  CONNECTING: {
    label: 'Conectando',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    description: 'Validando credenciais com os servidores do WhatsApp...',
  },
  CONNECTED: {
    label: 'Conectado',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    description: 'WhatsApp institucional ativo e pronto para receber e enviar mensagens.',
  },
  RECONNECTING: {
    label: 'Reconectando',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    description: 'Conexão interrompida temporariamente. Tentando restabelecer automaticamente.',
  },
  ERROR: {
    label: 'Erro de conexão',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    description: 'Ocorreu um problema na conexão. Tente novamente ou atualize o QR Code.',
  },
};

export default function WhatsAppConnectionPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const { socket } = useSocket();
  const [status, setStatus] = useState<WhatsAppStatus>({
    state: 'DISCONNECTED',
    qrCode: null,
    connectedNumber: null,
    connectedName: null,
    lastConnectedAt: null,
    lastError: null,
    hasStoredSession: false,
  });
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    if (authLoading || !user) return;
    if (user.perfil !== 'ADMIN') {
      toast.error('Acesso restrito a administradores.');
      router.replace('/');
      return;
    }
    whatsappApi
      .get<WhatsAppStatus>('/whatsapp/status')
      .then((res) => setStatus(res.data))
      .catch((err) => toast.error(extractApiError(err, 'Erro ao consultar status.')))
      .finally(() => setLoading(false));
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!socket) return;

    const onStatus = (next: WhatsAppStatus) => setStatus(next);
    const onQr = (payload: { qrCode: string }) =>
      setStatus((prev) => ({
        ...prev,
        state: 'WAITING_QR',
        qrCode: payload.qrCode,
      }));
    const onConnected = (next: WhatsAppStatus) => {
      setStatus(next);
      toast.success('WhatsApp conectado com sucesso!');
    };
    const onDisconnected = (next: WhatsAppStatus) => {
      setStatus(next);
    };

    socket.on('whatsapp:status', onStatus);
    socket.on('whatsapp:qr', onQr);
    socket.on('whatsapp:connected', onConnected);
    socket.on('whatsapp:disconnected', onDisconnected);

    return () => {
      socket.off('whatsapp:status', onStatus);
      socket.off('whatsapp:qr', onQr);
      socket.off('whatsapp:connected', onConnected);
      socket.off('whatsapp:disconnected', onDisconnected);
    };
  }, [socket]);

  const handleConnect = async () => {
    setActionBusy(true);
    try {
      const res = await whatsappApi.post<{ status: WhatsAppStatus }>('/whatsapp/connect');
      setStatus(res.data.status);
      toast.info('Inicializando conexão com o WhatsApp...');
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao iniciar conexão.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleDisconnect = async () => {
    const confirmed = window.confirm(
      'Deseja encerrar a conexão atual do WhatsApp e limpar a sessão local?'
    );
    if (!confirmed) return;

    setActionBusy(true);
    try {
      const res = await whatsappApi.post<{ status: WhatsAppStatus }>('/whatsapp/disconnect', {
        clearSession: true,
      });
      setStatus(res.data.status);
      toast.success('Sessão do WhatsApp desconectada.');
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao desconectar WhatsApp.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleRefreshQr = async () => {
    setActionBusy(true);
    try {
      const res = await whatsappApi.post<{ status: WhatsAppStatus }>('/whatsapp/refresh-qr');
      setStatus(res.data.status);
      toast.info('Gerando novo QR Code...');
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao atualizar QR Code.'));
    } finally {
      setActionBusy(false);
    }
  };

  const info = STATE_INFO[status.state];

  if (user && user.perfil !== 'ADMIN') return null;

  return (
    <AppShell>
      <div className="flex-1 overflow-y-auto bg-slate-50 p-6 md:p-8">
        <div className="mx-auto max-w-3xl space-y-6">
          {/* Cabeçalho da página */}
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Conexão WhatsApp
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Gerencie a sessão institucional do WhatsApp utilizada pela central
              Guarantã Connect.
            </p>
          </div>

          {/* Card principal */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                        status.state === 'CONNECTED'
                          ? 'bg-emerald-50 text-emerald-600'
                          : status.state === 'ERROR'
                          ? 'bg-red-50 text-red-600'
                          : 'bg-brand-50 text-brand-700'
                      }`}
                    >
                      {status.state === 'CONNECTED' ? (
                        <Wifi className="h-5 w-5" />
                      ) : status.state === 'INITIALIZING' ||
                        status.state === 'CONNECTING' ||
                        status.state === 'RECONNECTING' ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <WifiOff className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          Status da Conexão
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${info.badgeClass}`}
                        >
                          {info.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {info.description}
                      </p>
                    </div>
                  </div>

                  {/* Botões de ação */}
                  <div className="flex flex-wrap items-center gap-2">
                    {status.state !== 'CONNECTED' && (
                      <button
                        type="button"
                        disabled={
                          actionBusy ||
                          status.state === 'INITIALIZING' ||
                          status.state === 'CONNECTING'
                        }
                        onClick={() => void handleConnect()}
                        className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
                      >
                        <PlugZap className="h-4 w-4" />
                        Conectar
                      </button>
                    )}

                    {(status.state === 'WAITING_QR' ||
                      status.state === 'ERROR') && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleRefreshQr()}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                      >
                        <RefreshCw className="h-4 w-4" />
                        Atualizar QR Code
                      </button>
                    )}

                    {status.state !== 'DISCONNECTED' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleDisconnect()}
                        className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                      >
                        <Unplug className="h-4 w-4" />
                        Desconectar
                      </button>
                    )}
                  </div>
                </div>

                {/* Alerta de erro se houver */}
                {status.lastError && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{status.lastError}</span>
                  </div>
                )}

                {/* Área dinâmica: Conectado vs QR Code vs Desconectado */}
                <div className="mt-6">
                  {status.state === 'CONNECTED' ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-5">
                      <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        Conta institucional conectada
                      </div>
                      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="rounded-lg border border-emerald-100 bg-white p-3.5">
                          <div className="flex items-center gap-1.5 text-xs text-slate-500">
                            <Smartphone className="h-3.5 w-3.5" />
                            Número conectado
                          </div>
                          <p className="mt-1 text-sm font-semibold text-slate-900">
                            {status.connectedNumber
                              ? formatPhone(status.connectedNumber)
                              : 'Identificando...'}
                          </p>
                          {status.connectedName && (
                            <p className="text-xs text-slate-500">
                              {status.connectedName}
                            </p>
                          )}
                        </div>

                        <div className="rounded-lg border border-emerald-100 bg-white p-3.5">
                          <div className="flex items-center gap-1.5 text-xs text-slate-500">
                            <Clock className="h-3.5 w-3.5" />
                            Última conexão estabelecida
                          </div>
                          <p className="mt-1 text-sm font-semibold text-slate-900">
                            {status.lastConnectedAt
                              ? new Date(status.lastConnectedAt).toLocaleString(
                                  'pt-BR'
                                )
                              : 'Agora'}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : status.state === 'WAITING_QR' && status.qrCode ? (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50/70 p-6 text-center">
                      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <QRCodeSVG value={status.qrCode} size={232} level="M" />
                      </div>
                      <p className="mt-4 max-w-md text-xs leading-relaxed text-slate-600">
                        Escaneie o QR Code utilizando o WhatsApp do dispositivo que
                        deseja conectar. A sessão será armazenada localmente para
                        facilitar futuras reconexões.
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center">
                      <p className="max-w-md text-sm text-slate-600">
                        Escaneie o QR Code utilizando o WhatsApp do dispositivo que
                        deseja conectar. A sessão será armazenada localmente para
                        facilitar futuras reconexões.
                      </p>
                      <p className="mt-2 text-xs text-slate-400">
                        {status.hasStoredSession
                          ? 'Uma sessão anterior foi encontrada localmente e poderá ser reutilizada ao conectar.'
                          : 'Clique no botão "Conectar" acima para gerar o QR Code de pareamento.'}
                      </p>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Nota técnica institucional */}
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
            <div>
              <p className="font-medium text-slate-800">
                Armazenamento seguro de sessão
              </p>
              <p className="mt-0.5 leading-relaxed text-slate-500">
                As credenciais do WhatsApp ficam isoladas exclusivamente no servidor
                backend (pasta <code className="rounded bg-slate-100 px-1 py-0.5">auth_info_baileys/</code>)
                e nunca são expostas ao navegador. A arquitetura de integração é
                desacoplada para facilitar futura migração para a WhatsApp Business
                Platform oficial.
              </p>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
