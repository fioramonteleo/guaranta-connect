'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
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
  Wand2,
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
  getContactCategories,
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
  onCategoriesChange: (contactId: string, categorias: ContactCategory[]) => Promise<void>;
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
  onCategoriesChange,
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
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [quickRepliesOpen, setQuickRepliesOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const prevConversationIdRef = useRef<string | null>(null);

  useEffect(() => {
    setMenuOpen(false);
    setCategoryMenuOpen(false);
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
    setDraft('');
    isNearBottomRef.current = true;
    try {
      await onSendMessage(trimmed);
    } catch {
      // Restaura rascunho em caso de erro de rede
      setDraft(trimmed);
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
        extractApiError(err, 'Não foi possível gerar sugestão no momento.')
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
      <section className="hidden md:flex flex-1 flex-col items-center justify-center bg-[#f0f2f5] px-8 text-center">
        <MessageSquare
          className="h-10 w-10 text-[#8696a0]"
          strokeWidth={1.25}
        />
        <h2 className="mt-4 text-base font-normal text-[#41525d]">
          Guarantã Connect
        </h2>
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#667781]">
          Selecione uma conversa à esquerda para visualizar o histórico e responder.
        </p>
      </section>
    );
  }

  const activeCategories = getContactCategories(conversation.contact);

  const handleToggleCategory = async (cat: ContactCategory) => {
    const exists = activeCategories.includes(cat);
    if (exists && activeCategories.length === 1) {
      toast.info('O contato precisa manter ao menos uma categoria.');
      return;
    }
    const next = exists
      ? activeCategories.filter((c) => c !== cat)
      : [...activeCategories, cat];
    await onCategoriesChange(conversation.contact.id, next);
  };

  const filteredQuickReplies = quickReplies.filter(
    (q) => !q.categoria || activeCategories.includes(q.categoria)
  );

  let lastDateLabel = '';

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-[#efeae2]">
      {/* Cabeçalho estilo WhatsApp Web */}
      <header className="flex h-14 items-center justify-between gap-3 border-b border-[#d1d7db] bg-[#f0f2f5] px-4 shrink-0">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Voltar para lista"
            className="rounded p-1.5 text-[#54656f] hover:bg-[#e4e7ea] md:hidden"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <DefaultContactAvatar size="md" />

          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-medium text-[#111b21] leading-tight">
              {conversation.contact.nome}
            </h2>
            <p className="truncate text-xs text-[#667781]">
              {formatPhone(conversation.contact.telefone)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Seletor multi-categoria discreto */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setCategoryMenuOpen((v) => !v)}
              className="flex items-center gap-1 rounded border border-[#d1d7db] bg-white px-2.5 py-1 text-xs text-[#111b21] hover:bg-[#f5f6f6]"
            >
              <span>
                {activeCategories.map((c) => getCategoryMeta(c).shortLabel).join(', ')}
              </span>
            </button>

            {categoryMenuOpen && (
              <div className="absolute right-0 mt-1 w-48 rounded border border-[#d1d7db] bg-white py-1 shadow-md z-30">
                <p className="border-b border-[#e9edef] px-3 py-1.5 text-[10px] font-medium uppercase text-[#667781]">
                  Filtros do contato
                </p>
                {(
                  [
                    { key: 'FUNCIONARIO_PREFEITURA', label: 'Funcionário' },
                    { key: 'CDHU', label: 'CDHU' },
                    { key: 'OUTROS', label: 'Outros' },
                  ] as Array<{ key: ContactCategory; label: string }>
                ).map((opt) => {
                  const checked = activeCategories.includes(opt.key);
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => void handleToggleCategory(opt.key)}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-[#111b21] hover:bg-[#f0f2f5]"
                    >
                      <span>{opt.label}</span>
                      {checked && <Check className="h-3.5 w-3.5 text-[#2563EB]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleContactPanel}
            title={contactPanelOpen ? 'Fechar dados do contato' : 'Dados do contato'}
            aria-label="Dados do contato"
            className={`rounded p-2 transition-colors ${
              contactPanelOpen
                ? 'bg-[#d9e2ec] text-[#111b21]'
                : 'text-[#54656f] hover:bg-[#e4e7ea] hover:text-[#111b21]'
            }`}
          >
            <PanelRight className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Mais opções"
              className="rounded p-2 text-[#54656f] hover:bg-[#e4e7ea] hover:text-[#111b21]"
            >
              <MoreVertical className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-1 w-52 rounded border border-[#d1d7db] bg-white py-1 shadow-md z-30">
                <div className="border-b border-[#e9edef] px-3 py-2">
                  <label className="mb-1 block text-[10px] font-medium uppercase text-[#667781]">
                    Status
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
                    className="w-full rounded border border-[#d1d7db] bg-white px-2 py-1 text-xs text-[#111b21] focus:outline-none"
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
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-[#111b21] hover:bg-[#f0f2f5]"
                >
                  {conversation.unreadCount > 0 ? (
                    <>
                      <MailOpen className="h-3.5 w-3.5 text-[#54656f]" />
                      Marcar como lida
                    </>
                  ) : (
                    <>
                      <Mail className="h-3.5 w-3.5 text-[#54656f]" />
                      Marcar como não lida
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleArchiveWithConfirm()}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-[#111b21] hover:bg-[#f0f2f5]"
                >
                  {conversation.status === 'ARQUIVADO' ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5 text-[#54656f]" />
                      Reabrir conversa
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5 text-[#54656f]" />
                      Arquivar conversa
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Histórico de mensagens estilo WhatsApp Web */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 sm:px-8 py-4 space-y-1.5"
      >
        {hasMoreMessages && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              disabled={loadingMore}
              onClick={onLoadMore}
              className="inline-flex items-center gap-1.5 rounded bg-white/90 px-3 py-1 text-xs text-[#54656f] shadow-xs hover:bg-white disabled:opacity-50"
            >
              {loadingMore && <Loader2 className="h-3 w-3 animate-spin" />}
              Carregar mensagens anteriores
            </button>
          </div>
        )}

        {loadingMessages ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#54656f]" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <span className="rounded bg-white/85 px-3 py-1.5 text-xs text-[#54656f]">
              Nenhuma mensagem registrada nesta conversa.
            </span>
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
                    <span className="rounded bg-white/90 px-2.5 py-1 text-[11px] text-[#54656f] shadow-2xs">
                      {dateLabel}
                    </span>
                  </div>
                )}

                {isSystem ? (
                  <div className="flex justify-center py-1">
                    <span className="rounded bg-white/80 px-2.5 py-1 text-xs text-[#54656f]">
                      {msg.conteudo}
                    </span>
                  </div>
                ) : (
                  <div
                    className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[82%] sm:max-w-[65%] rounded-md px-3 py-1.5 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${
                        isFailed
                          ? 'bg-red-50 text-red-900 border border-red-200'
                          : isOutbound
                          ? 'bg-[#d9fdd3] text-[#111b21]'
                          : 'bg-white text-[#111b21]'
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words text-[14px] leading-[19px]">
                        {msg.conteudo}
                      </p>
                      <div className="mt-0.5 flex items-center justify-end gap-1 text-[10.5px] text-[#667781]">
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
                              <CheckCheck className="h-3.5 w-3.5 text-[#53bdeb]" />
                            )}
                            {msg.status === 'FAILED' && (
                              <span className="inline-flex items-center gap-0.5 text-red-600">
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

      {/* Barra de envio estilo WhatsApp Web */}
      <div className="relative border-t border-[#d1d7db] bg-[#f0f2f5] px-3 py-2.5 shrink-0">
        {quickRepliesOpen && (
          <div className="absolute bottom-full left-3 mb-2 w-80 max-w-[calc(100%-1.5rem)] rounded border border-[#d1d7db] bg-white p-2 shadow-md z-20">
            <div className="flex items-center justify-between border-b border-[#e9edef] px-2 pb-1.5 mb-1">
              <span className="text-xs font-medium text-[#111b21]">
                Respostas rápidas
              </span>
              <button
                type="button"
                onClick={() => setQuickRepliesOpen(false)}
                className="text-[11px] text-[#667781] hover:text-[#111b21]"
              >
                Fechar
              </button>
            </div>
            <div className="max-h-52 overflow-y-auto divide-y divide-[#f0f2f5]">
              {filteredQuickReplies.length === 0 ? (
                <p className="px-2 py-3 text-center text-xs text-[#667781]">
                  Nenhuma resposta rápida cadastrada.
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
                    className="w-full px-2 py-2 text-left hover:bg-[#f5f6f6]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#111b21]">
                        {qr.titulo}
                      </span>
                      <span className="text-[10px] font-mono text-[#667781]">
                        {qr.atalho}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-[#667781]">
                      {qr.conteudo}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => setQuickRepliesOpen((v) => !v)}
            title="Respostas rápidas"
            aria-label="Respostas rápidas"
            className="flex h-10 w-9 shrink-0 items-center justify-center rounded text-[#54656f] hover:bg-[#e4e7ea] hover:text-[#111b21]"
          >
            <Zap className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => void handleSuggestAi()}
            disabled={suggestingAi}
            title="Sugerir resposta automática"
            aria-label="Sugerir resposta"
            className="flex h-10 w-9 shrink-0 items-center justify-center rounded text-[#54656f] hover:bg-[#e4e7ea] hover:text-[#111b21] disabled:opacity-50"
          >
            {suggestingAi ? (
              <Loader2 className="h-[18px] w-[18px] animate-spin" />
            ) : (
              <Wand2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
            )}
          </button>

          <textarea
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Digite uma mensagem"
            className="max-h-32 min-h-[40px] flex-1 resize-none rounded-md bg-white px-3.5 py-2 text-[14px] text-[#111b21] placeholder:text-[#667781] focus:outline-none"
          />

          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={sending || !draft.trim()}
            aria-label="Enviar mensagem"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#2563EB] text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
