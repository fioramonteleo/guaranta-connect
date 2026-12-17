'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  Loader2,
  Zap,
  Plus,
  Trash2,
  Database,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { api, whatsappApi, extractApiError } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { AuditLogItem, ContactCategory, QuickReply } from '@/types';

interface AiStatusInfo {
  configured: boolean;
  model: string;
}

interface AiTestResult {
  ok: boolean;
  model: string;
  message: string;
  latencyMs?: number;
}

export default function SettingsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  // IA Gemini
  const [aiStatus, setAiStatus] = useState<AiStatusInfo | null>(null);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<AiTestResult | null>(null);

  // Respostas Rápidas
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);
  const [qrTitulo, setQrTitulo] = useState('');
  const [qrAtalho, setQrAtalho] = useState('/');
  const [qrCategoria, setQrCategoria] = useState<string>('');
  const [qrConteudo, setQrConteudo] = useState('');
  const [savingQr, setSavingQr] = useState(false);

  // Auditoria & Backup
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [retentionDays, setRetentionDays] = useState<number>(365);
  const [backingUp, setBackingUp] = useState(false);

  useEffect(() => {
    if (authLoading || !user) return;
    if (user.perfil !== 'ADMIN') {
      toast.error('Acesso restrito a administradores.');
      router.replace('/');
      return;
    }

    api
      .get<AiStatusInfo>('/ai/status')
      .then((res) => setAiStatus(res.data))
      .catch(() => {});

    api
      .get<{ quickReplies: QuickReply[] }>('/settings/quick-replies')
      .then((res) => setQuickReplies(res.data.quickReplies))
      .catch(() => {});

    api
      .get<{ logs: AuditLogItem[]; lgpdRetentionDays: number }>(
        '/settings/audit-logs'
      )
      .then((res) => {
        setAuditLogs(res.data.logs);
        setRetentionDays(res.data.lgpdRetentionDays);
      })
      .catch(() => {});
  }, [authLoading, user, router]);

  const handleTestAi = async () => {
    setTestingAi(true);
    setAiTestResult(null);
    try {
      const res = await api.post<AiTestResult>('/ai/test-connection');
      setAiTestResult(res.data);
      if (res.data.ok) {
        toast.success('Conexão com Google Gemini validada com sucesso!');
      } else {
        toast.error(res.data.message);
      }
    } catch (err) {
      const msg = extractApiError(err, 'Falha ao testar conexão com a API Gemini.');
      setAiTestResult({
        ok: false,
        model: aiStatus?.model || 'gemini-2.5-flash',
        message: msg,
      });
      toast.error(msg);
    } finally {
      setTestingAi(false);
    }
  };

  const handleAddQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingQr(true);
    try {
      const res = await api.post<{ quickReply: QuickReply }>(
        '/settings/quick-replies',
        {
          titulo: qrTitulo.trim(),
          atalho: qrAtalho.trim(),
          categoria: (qrCategoria || null) as ContactCategory | null,
          conteudo: qrConteudo.trim(),
        }
      );
      setQuickReplies((prev) => [...prev, res.data.quickReply]);
      setQrTitulo('');
      setQrAtalho('/');
      setQrCategoria('');
      setQrConteudo('');
      toast.success('Resposta rápida adicionada.');
    } catch (err) {
      toast.error(extractApiError(err, 'Não foi possível criar resposta rápida.'));
    } finally {
      setSavingQr(false);
    }
  };

  const handleDeleteQuickReply = async (id: string) => {
    if (!window.confirm('Remover esta resposta rápida?')) return;
    try {
      await api.delete(`/settings/quick-replies/${id}`);
      setQuickReplies((prev) => prev.filter((q) => q.id !== id));
      toast.success('Resposta rápida removida.');
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao remover resposta rápida.'));
    }
  };

  const handleBackup = async () => {
    setBackingUp(true);
    try {
      const res = await whatsappApi.post<{ filename: string; message: string }>(
        '/settings/backup'
      );
      toast.success(`${res.data.message} (${res.data.filename})`);
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao realizar backup local.'));
    } finally {
      setBackingUp(false);
    }
  };

  if (user && user.perfil !== 'ADMIN') return null;

  return (
    <AppShell>
      <div className="flex-1 overflow-y-auto bg-slate-50 p-6 md:p-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Configurações do Sistema
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Inteligência Artificial, respostas rápidas de atendimento, backup
              local e auditoria LGPD.
            </p>
          </div>

          {/* Seção 1: INTELIGÊNCIA ARTIFICIAL */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-900">
                    Inteligência Artificial
                  </h2>
                  <p className="text-xs text-slate-500">
                    Integração oficial com Google Gemini (SDK @google/genai)
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleTestAi()}
                disabled={testingAi}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
              >
                {testingAi ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Testar conexão
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                <span className="text-xs text-slate-500">
                  Status da configuração (backend/.env)
                </span>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {aiStatus?.configured
                    ? 'Chave GEMINI_API_KEY detectada'
                    : 'Chave GEMINI_API_KEY não configurada'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Execute o teste de conexão para confirmar resposta real da API.
                </p>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                <span className="text-xs text-slate-500">Modelo utilizado</span>
                <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
                  {aiStatus?.model || 'gemini-2.5-flash'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Sugestão de respostas institucionais e extração estruturada de dados.
                </p>
              </div>
            </div>

            {aiTestResult && (
              <div
                className={`mt-4 flex items-start gap-3 rounded-xl border p-4 text-xs ${
                  aiTestResult.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {aiTestResult.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                )}
                <div>
                  <p className="font-semibold">
                    {aiTestResult.ok
                      ? `Conexão validada com sucesso (${aiTestResult.latencyMs ?? 0} ms)`
                      : 'Falha na validação da conexão'}
                  </p>
                  <p className="mt-0.5">{aiTestResult.message}</p>
                </div>
              </div>
            )}
          </section>

          {/* Seção 2: RESPOSTAS RÁPIDAS */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Zap className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-900">
                  Respostas Rápidas
                </h2>
                <p className="text-xs text-slate-500">
                  Atalhos institucionais inseridos no campo de digitação para agilizar o atendimento
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {quickReplies.map((qr) => (
                <div
                  key={qr.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-800">
                        {qr.titulo}
                      </span>
                      <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-600 border border-slate-200">
                        {qr.atalho}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{qr.conteudo}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteQuickReply(qr.id)}
                    title="Remover resposta rápida"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleAddQuickReply}
              className="mt-5 rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
            >
              <p className="text-xs font-semibold text-slate-700">
                Adicionar nova resposta rápida
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={qrTitulo}
                  onChange={(e) => setQrTitulo(e.target.value)}
                  placeholder="Título (ex: Protocolo Geral)"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
                />
                <input
                  type="text"
                  required
                  value={qrAtalho}
                  onChange={(e) => setQrAtalho(e.target.value)}
                  placeholder="/atalho"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
                />
                <select
                  value={qrCategoria}
                  onChange={(e) => setQrCategoria(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
                >
                  <option value="">Todas as categorias</option>
                  <option value="CDHU">Somente CDHU</option>
                  <option value="FUNCIONARIO_PREFEITURA">
                    Somente Funcionário
                  </option>
                  <option value="OUTROS">Somente Outros</option>
                </select>
              </div>
              <textarea
                rows={2}
                required
                value={qrConteudo}
                onChange={(e) => setQrConteudo(e.target.value)}
                placeholder="Texto da resposta rápida..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-brand-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingQr}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {savingQr ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Cadastrar resposta rápida
              </button>
            </form>
          </section>

          {/* Seção 3: SEGURANÇA, LGPD E BACKUP */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-900">
                    Segurança, LGPD e Backup Local
                  </h2>
                  <p className="text-xs text-slate-500">
                    Retenção institucional configurada para {retentionDays} dias • Banco SQLite local
                  </p>
                </div>
              </div>

              {user?.perfil === 'ADMIN' && (
                <button
                  type="button"
                  onClick={() => void handleBackup()}
                  disabled={backingUp}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {backingUp ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Database className="h-4 w-4 text-brand-600" />
                  )}
                  Gerar Backup SQLite
                </button>
              )}
            </div>

            {auditLogs.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold text-slate-700">
                  Últimos registros de auditoria
                </p>
                <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-100">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 font-medium">Data/Hora</th>
                        <th className="px-3 py-2 font-medium">Usuário</th>
                        <th className="px-3 py-2 font-medium">Ação</th>
                        <th className="px-3 py-2 font-medium">Detalhes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                            {new Date(log.createdAt).toLocaleString('pt-BR')}
                          </td>
                          <td className="px-3 py-2">
                            {log.user?.nome || 'Sistema'}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px]">
                            {log.acao}
                          </td>
                          <td className="px-3 py-2 text-slate-500">
                            {log.detalhes || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
