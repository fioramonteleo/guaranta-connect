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
} from '@/utils/formatters';
import { api, extractApiError } from '@/services/api';
import { DefaultContactAvatar } from '@/components/ui/DefaultContactAvatar';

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

  useEffect(() => {
    setMenuOpen(false);
    setQuickRepliesOpen(false);
    if (conversation?.id !== prevConversationIdRef.current) {
      prevConversationIdRef.current = conversation?.id ?? null;
      isNearBottomRef.current = true;
    }
  }, [conversation?.id]);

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
      // Preserva rascunho em caso de erro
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
      toast.success('Sugestão inserida. Revise antes de enviar.');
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
      `Deseja arquivar o atendimento de ${conversation.contact.nome}?`
    );
    if (confirmed) {
      await onStatusChange(conversation.id, 'ARQUIVADO');
    }
  };

  if (!conversation) {
    return (
      <section className="hidden md:flex flex-1 flex-col items-center justify-center bg-[#F8FAFC] px-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#6B7280]">
          <MessageSquare className="h-5 w-5" strokeWidth={1.75} />
        </div>
        <h2 className="mt-4 text-sm font-semibold text-[#1F2937]">
          Guarantã Connect
        </h2>
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#6B7280]">
          Carregue e selecione uma conversa à esquerda para visualizar o
          histórico e realizar o atendimento.
        </p>
      </section>
    );
  }

  const filteredQuickReplies = quickReplies.filter(
    (q) => !q.categoria || q.categoria === conversation.contact.categoria
  );

  let lastDateLabel = '';

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-[#F8FAFC]">
      {/* Cabeçalho enxuto */}
      <header className="flex items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white px-4 py-3 shrink-0">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Voltar para lista"
            className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F8FAFC] md:hidden"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <DefaultContactAvatar size="md" />

          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-[#1F2937]">
              {conversation.contact.nome}
            </h2>
            <p className="truncate text-xs text-[#6B7280]">
              {formatPhone(conversation.contact.telefone)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Seletor discreto de categoria */}
          <select
            aria-label="Categoria do contato"
            value={conversation.contact.categoria}
            onChange={(e) =>
              void onCategoryChange(
                conversation.contact.id,
                e.target.value as ContactCategory
              )
            }
            className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="FUNCIONARIO_PREFEITURA">Funcionário</option>
            <option value="CLT">CLT</option>
            <option value="CDHU">CDHU</option>
            <option value="OUTROS">Outros</option>
          </select>

          {/* Botão abrir/fechar Card do Contato */}
          <button
            type="button"
            onClick={onToggleContactPanel}
            title={contactPanelOpen ? 'Fechar Card do Contato' : 'Abrir Card do Contato'}
            className={`rounded-lg border p-2 transition ${
              contactPanelOpen
                ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                : 'border-[#E5E7EB] bg-white text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#1F2937]'
            }`}
          >
            <PanelRight className="h-4 w-4" strokeWidth={1.75} />
          </button>

          {/* Menu discreto para ações adicionais (status, não lida, arquivar) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Mais opções"
              className="rounded-lg border border-[#E5E7EB] bg-white p-2 text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#1F2937]"
            >
              <MoreVertical className="h-4 w-4" strokeWidth={1.75} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-1.5 w-56 rounded-lg border border-[#E5E7EB] bg-white py-1.5 shadow-sm z-30">
                <div className="border-b border-[#E5E7EB] px-3 py-2">
                  <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-[#6B7280]">
                    Status do atendimento
                  </label>
                  <select
                    value={conversation.status}
                    onChange={(e) => {
                      setMenuOpen(false);
                      void onStatusChange(
                        conversation.id,
                        e.target.value as ConversationStatus
                      );
                    }}
                    className="w-full rounded border border-[#E5E7EB] bg-white px-2 py-1 text-xs text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="ABERTO">Aberto</option>
                    <option value="EM_ATENDIMENTO">Em atendimento</option>
                    <option value="AGUARDANDO_RETORNO">Aguardando retorno</option>
                    <option value="RESOLVIDO">Resolvido</option>
                    <option value="ARQUIVADO">Arquivado</option>
                  </select>
                </div>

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
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-[#1F2937] hover:bg-[#F8FAFC]"
                >
                  {conversation.unreadCount > 0 ? (
                    <>
                      <MailOpen className="h-3.5 w-3.5 text-[#6B7280]" />
                      Marcar como lida
                    </>
                  ) : (
                    <>
                      <Mail className="h-3.5 w-3.5 text-[#6B7280]" />
                      Marcar como não lida
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleArchiveWithConfirm()}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-[#1F2937] hover:bg-[#F8FAFC]"
                >
                  {conversation.status === 'ARQUIVADO' ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5 text-[#6B7280]" />
                      Reabrir conversa
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5 text-[#6B7280]" />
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
        className="flex-1 overflow-y-auto px-5 py-5 space-y-3"
      >
        {hasMoreMessages && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              disabled={loadingMore}
              onClick={onLoadMore}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-1 text-xs font-medium text-[#6B7280] hover:bg-[#F8FAFC] disabled:opacity-50"
            >
              {loadingMore && <Loader2 className="h-3 w-3 animate-spin" />}
              Carregar mensagens anteriores
            </button>
          </div>
        )}

        {loadingMessages ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-xs text-[#6B7280]">
              Nenhuma mensagem registrada nesta conversa.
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
                    <span className="rounded-full border border-[#E5E7EB] bg-white px-3 py-0.5 text-[11px] text-[#6B7280]">
                      {dateLabel}
                    </span>
                  </div>
                )}

                {isSystem ? (
                  <div className="flex justify-center">
                    <span className="rounded-md bg-[#E5E7EB]/60 px-3 py-1 text-xs text-[#6B7280]">
                      {msg.conteudo}
                    </span>
                  </div>
                ) : (
                  <div
                    className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[82%] sm:max-w-[70%] rounded-xl px-3.5 py-2.5 ${
                        isFailed
                          ? 'bg-red-50 text-red-800 border border-red-200'
                          : isOutbound
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-white text-[#1F2937] border border-[#E5E7EB]'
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
                            : 'text-[#6B7280]'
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
                              <span className="inline-flex items-center gap-0.5">
                                <AlertCircle className="h-3 w-3" />
                                Falha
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
      <div className="relative border-t border-[#E5E7EB] bg-white px-4 py-3 shrink-0">
        {quickRepliesOpen && (
          <div className="absolute bottom-full left-4 mb-2 w-80 max-w-[calc(100%-2rem)] rounded-lg border border-[#E5E7EB] bg-white p-2 shadow-sm z-20">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-2 pb-1.5 mb-1">
              <span className="text-xs font-medium text-[#1F2937]">
                Respostas Rápidas
              </span>
              <button
                type="button"
                onClick={() => setQuickRepliesOpen(false)}
                className="text-[11px] text-[#6B7280] hover:text-[#1F2937]"
              >
                Fechar
              </button>
            </div>
            <div className="max-h-52 overflow-y-auto space-y-1">
              {filteredQuickReplies.length === 0 ? (
                <p className="px-2 py-3 text-center text-xs text-[#6B7280]">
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
                    className="w-full rounded-md px-2.5 py-2 text-left transition hover:bg-[#F8FAFC]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#1F2937]">
                        {qr.titulo}
                      </span>
                      <span className="rounded bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-mono text-[#6B7280]">
                        {qr.atalho}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-[#6B7280]">
                      {qr.conteudo}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <div className="mb-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQuickRepliesOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs text-[#6B7280] transition hover:bg-[#F8FAFC] hover:text-[#1F2937]"
          >
            <Zap className="h-3.5 w-3.5" />
            Respostas rápidas
          </button>

          <button
            type="button"
            onClick={() => void handleSuggestAi()}
            disabled={suggestingAi}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs text-[#2563EB] transition hover:bg-[#EFF6FF] disabled:opacity-60"
          >
            {suggestingAi ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Gerando sugestão...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Sugerir resposta com IA
              </>
            )}
          </button>
        </div>

        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Digite uma mensagem..."
            className="max-h-36 min-h-[42px] flex-1 resize-none rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-sm text-[#1F2937] placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />

          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={sending || !draft.trim()}
            aria-label="Enviar mensagem"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-4 text-xs font-medium text-white transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50"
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
