'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Sparkles,
  PanelRight,
  MoreVertical,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  AlertCircle,
  Loader2,
  Zap,
  Archive,
  RotateCcw,
  MailOpen,
  Mail,
  MessageSquare,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ContactCategory,
  Conversation,
  ConversationStatus,
  Message,
  QuickReply,
} from '@/types';
import {
  formatDateSeparator,
  formatPhone,
  formatShortTime,
  getCategoryMeta,
  getInitials,
} from '@/utils/formatters';
import { api, extractApiError } from '@/services/api';

interface ChatAreaProps {
  conversation: Conversation | null;
  messages: Message[];
  loadingMessages: boolean;
  hasMoreMessages: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onSendMessage: (content: string) => Promise<void>;
  onCategoryChange: (contactId: string, categoria: ContactCategory) => Promise<void>;
  onStatusChange: (conversationId: string, status: ConversationStatus) => Promise<void>;
  onMarkUnread: (conversationId: string) => Promise<void>;
  onMarkRead: (conversationId: string) => Promise<void>;
  contactPanelOpen: boolean;
  onToggleContactPanel: () => void;
  onBackMobile: () => void;
  quickReplies: QuickReply[];
}

export function ChatArea({
  conversation,
  messages,
  loadingMessages,
  hasMoreMessages,
  loadingMore,
  onLoadMore,
  onSendMessage,
  onCategoryChange,
  onStatusChange,
  onMarkUnread,
  onMarkRead,
  contactPanelOpen,
  onToggleContactPanel,
  onBackMobile,
  quickReplies,
}: ChatAreaProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [suggestingAi, setSuggestingAi] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [quickRepliesOpen, setQuickRepliesOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const prevConversationIdRef = useRef<string | null>(null);

  // Limpa menus ao trocar de conversa
  useEffect(() => {
    setMenuOpen(false);
    setQuickRepliesOpen(false);
    if (conversation?.id !== prevConversationIdRef.current) {
      prevConversationIdRef.current = conversation?.id ?? null;
      isNearBottomRef.current = true;
    }
  }, [conversation?.id]);

  // Auto-scroll inteligente: rola ao final apenas se o usuário já estiver próximo do final
  useEffect(() => {
    if (isNearBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, conversation?.id]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom < 120;
  };

  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!trimmed || sending || !conversation) return;
    setSending(true);
    isNearBottomRef.current = true;
    try {
      await onSendMessage(trimmed);
      setDraft('');
    } catch {
      // Erro já notificado pelo handler pai; preserva o rascunho
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleSuggestAi = async () => {
    if (!conversation || suggestingAi) return;
    setSuggestingAi(true);
    try {
      const res = await api.post<{ suggestion: string }>('/ai/suggest-reply', {
        conversationId: conversation.id,
      });
      setDraft(res.data.suggestion);
      toast.success('Sugestão gerada pela IA. Revise antes de enviar.');
    } catch (err) {
      toast.error(
        extractApiError(err, 'Não foi possível gerar sugestão com a IA.')
      );
    } finally {
      setSuggestingAi(false);
    }
  };

  const handleArchiveWithConfirm = async () => {
    if (!conversation) return;
    setMenuOpen(false);
    if (conversation.status === 'ARQUIVADO') {
      await onStatusChange(conversation.id, 'ABERTO');
      return;
    }
    const confirmed = window.confirm(
      `Deseja arquivar o atendimento de ${conversation.contact.nome}? Ele permanecerá salvo no histórico e poderá ser reaberto posteriormente.`
    );
    if (confirmed) {
      await onStatusChange(conversation.id, 'ARQUIVADO');
    }
  };

  if (!conversation) {
    return (
      <section className="hidden md:flex flex-1 flex-col items-center justify-center bg-slate-50 px-8 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-sm ring-1 ring-slate-200">
          <MessageSquare className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-slate-800">
          Central de Atendimento Guarantã Connect
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-slate-500">
          Selecione uma conversa na lista ao lado para acompanhar o histórico,
          classificar o cidadão, utilizar sugestões da inteligência artificial ou
          atualizar os dados cadastrais.
        </p>
      </section>
    );
  }

  const cat = getCategoryMeta(conversation.contact.categoria);
  const filteredQuickReplies = quickReplies.filter(
    (q) => !q.categoria || q.categoria === conversation.contact.categoria
  );

  // Agrupar mensagens por data
  let lastDateLabel = '';

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-slate-50">
      {/* Cabeçalho do chat */}
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 shrink-0">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Voltar para lista de conversas"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 md:hidden"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${cat.avatarClass}`}
          >
            {getInitials(conversation.contact.nome)}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-slate-900">
                {conversation.contact.nome}
              </h2>
              <span
                className={`hidden sm:inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${cat.badgeClass}`}
              >
                {cat.label}
              </span>
            </div>
            <p className="truncate text-xs text-slate-500">
              {formatPhone(conversation.contact.telefone)}
            </p>
          </div>
        </div>

        {/* Controles rápidos do cabeçalho */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Seletor rápido de categoria */}
          <select
            aria-label="Categoria do contato"
            value={conversation.contact.categoria}
            onChange={(e) =>
              void onCategoryChange(
                conversation.contact.id,
                e.target.value as ContactCategory
              )
            }
            className="hidden sm:block rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-white focus:border-brand-500 focus:outline-none"
          >
            <option value="FUNCIONARIO_PREFEITURA">Funcionário Prefeitura</option>
            <option value="CDHU">CDHU</option>
            <option value="OUTROS">Outros</option>
          </select>

          {/* Seletor de status de atendimento */}
          <select
            aria-label="Status do atendimento"
            value={conversation.status}
            onChange={(e) =>
              void onStatusChange(
                conversation.id,
                e.target.value as ConversationStatus
              )
            }
            className="hidden lg:block rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-white focus:border-brand-500 focus:outline-none"
          >
            <option value="ABERTO">Aberto</option>
            <option value="EM_ATENDIMENTO">Em atendimento</option>
            <option value="AGUARDANDO_RETORNO">Aguardando retorno</option>
            <option value="RESOLVIDO">Resolvido</option>
            <option value="ARQUIVADO">Arquivado</option>
          </select>

          {/* Botão abrir/fechar Card do Contato */}
          <button
            type="button"
            onClick={onToggleContactPanel}
            title={contactPanelOpen ? 'Fechar card do contato' : 'Abrir card do contato'}
            className={`rounded-lg border p-2 transition ${
              contactPanelOpen
                ? 'border-brand-200 bg-brand-50 text-brand-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <PanelRight className="h-4 w-4" />
          </button>

          {/* Menu de ações adicionais */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Mais ações"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
            >
              <MoreVertical className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg z-30">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    if (conversation.unreadCount > 0) {
                      void onMarkRead(conversation.id);
                    } else {
                      void onMarkUnread(conversation.id);
                    }
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                >
                  {conversation.unreadCount > 0 ? (
                    <>
                      <MailOpen className="h-4 w-4 text-slate-500" />
                      Marcar como lida
                    </>
                  ) : (
                    <>
                      <Mail className="h-4 w-4 text-slate-500" />
                      Marcar como não lida
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleArchiveWithConfirm()}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                >
                  {conversation.status === 'ARQUIVADO' ? (
                    <>
                      <RotateCcw className="h-4 w-4 text-emerald-600" />
                      Reabrir conversa
                    </>
                  ) : (
                    <>
                      <Archive className="h-4 w-4 text-amber-600" />
                      Arquivar conversa
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Histórico de mensagens */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5"
      >
        {hasMoreMessages && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              disabled={loadingMore}
              onClick={onLoadMore}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-medium text-slate-600 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            >
              {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Carregar mensagens anteriores
            </button>
          </div>
        )}

        {loadingMessages ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
            <p className="text-sm font-medium text-slate-600">
              Nenhuma mensagem nesta conversa ainda
            </p>
            <p className="mt-1 text-xs">
              Envie a primeira mensagem abaixo ou use uma resposta rápida.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const dateLabel = formatDateSeparator(msg.timestamp);
            const showDateSeparator = dateLabel !== lastDateLabel;
            lastDateLabel = dateLabel;

            const isOutbound = msg.direcao === 'OUTBOUND';
            const isSystem = msg.direcao === 'SYSTEM';
            const isFailed = msg.status === 'FAILED';

            return (
              <React.Fragment key={msg.id}>
                {showDateSeparator && (
                  <div className="flex justify-center py-2">
                    <span className="rounded-full border border-slate-200 bg-white px-3 py-0.5 text-[11px] font-medium text-slate-500 shadow-xs">
                      {dateLabel}
                    </span>
                  </div>
                )}

                {isSystem ? (
                  <div className="flex justify-center">
                    <span className="rounded-lg bg-slate-200/70 px-3 py-1 text-xs text-slate-600">
                      {msg.conteudo}
                    </span>
                  </div>
                ) : (
                  <div
                    className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[82%] sm:max-w-[72%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                        isFailed
                          ? 'bg-red-50 text-red-900 border border-red-200 rounded-br-sm'
                          : isOutbound
                          ? 'bg-brand-600 text-white rounded-br-sm'
                          : 'bg-white text-slate-800 border border-slate-200/80 rounded-bl-sm'
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                        {msg.conteudo}
                      </p>
                      <div
                        className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                          isFailed
                            ? 'text-red-600'
                            : isOutbound
                            ? 'text-blue-100'
                            : 'text-slate-400'
                        }`}
                      >
                        <span>{formatShortTime(msg.timestamp)}</span>
                        {isOutbound && (
                          <>
                            {msg.status === 'PENDING' && (
                              <Clock className="h-3 w-3" />
                            )}
                            {msg.status === 'SENT' && (
                              <Check className="h-3 w-3" />
                            )}
                            {(msg.status === 'DELIVERED' ||
                              msg.status === 'READ') && (
                              <CheckCheck className="h-3.5 w-3.5" />
                            )}
                            {msg.status === 'FAILED' && (
                              <span className="inline-flex items-center gap-0.5 font-medium">
                                <AlertCircle className="h-3 w-3" />
                                Falha no envio
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Barra de envio */}
      <div className="relative border-t border-slate-200 bg-white px-4 py-3 shrink-0">
        {/* Popover de Respostas Rápidas */}
        {quickRepliesOpen && (
          <div className="absolute bottom-full left-4 mb-2 w-80 max-w-[calc(100%-2rem)] rounded-xl border border-slate-200 bg-white p-2 shadow-lg z-20">
            <div className="flex items-center justify-between border-b border-slate-100 px-2 pb-1.5 mb-1">
              <span className="text-xs font-semibold text-slate-700">
                Respostas Rápidas
              </span>
              <button
                type="button"
                onClick={() => setQuickRepliesOpen(false)}
                className="text-[11px] text-slate-400 hover:text-slate-600"
              >
                Fechar
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1">
              {filteredQuickReplies.length === 0 ? (
                <p className="px-2 py-3 text-center text-xs text-slate-400">
                  Nenhuma resposta rápida configurada.
                </p>
              ) : (
                filteredQuickReplies.map((qr) => (
                  <button
                    key={qr.id}
                    type="button"
                    onClick={() => {
                      setDraft(qr.conteudo);
                      setQuickRepliesOpen(false);
                    }}
                    className="w-full rounded-lg px-2.5 py-2 text-left transition hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-800">
                        {qr.titulo}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-500">
                        {qr.atalho}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                      {qr.conteudo}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Linha de ações de produtividade e IA */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setQuickRepliesOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
            >
              <Zap className="h-3.5 w-3.5 text-amber-500" />
              Respostas rápidas
            </button>

            <button
              type="button"
              onClick={() => void handleSuggestAi()}
              disabled={suggestingAi}
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 transition hover:bg-brand-100 disabled:opacity-60"
            >
              {suggestingAi ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Gerando sugestão com IA...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Sugerir resposta com IA
                </>
              )}
            </button>
          </div>
          <span className="hidden sm:inline text-[11px] text-slate-400">
            Enter envia • Shift + Enter quebra linha
          </span>
        </div>

        {/* Campo de texto + botão enviar */}
        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Digite sua resposta institucional..."
            className="max-h-36 min-h-[44px] flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/15"
          />

          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={sending || !draft.trim()}
            aria-label="Enviar mensagem"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white shadow-xs transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">Enviar</span>
          </button>
        </div>
      </div>
    </section>
  );
}
