'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { ConversationList } from '@/components/chat/ConversationList';
import { ChatArea } from '@/components/chat/ChatArea';
import { ContactCard } from '@/components/contacts/ContactCard';
import { NewContactModal } from '@/components/contacts/NewContactModal';
import { api, whatsappApi, extractApiError } from '@/services/api';
import { useSocket } from '@/contexts/SocketContext';
import { getContactCategories } from '@/utils/formatters';
import {
  CategoryFilterOption,
  Contact,
  ContactCategory,
  Conversation,
  ConversationStatus,
  Message,
  QuickReply,
} from '@/types';

function matchesActiveCategory(
  contact: Pick<Contact, 'categoria' | 'categorias'>,
  filter: CategoryFilterOption
): boolean {
  if (filter === 'ALL') return true;
  const cats = getContactCategories(contact);
  if (filter === 'FUNCIONARIO') return cats.includes('FUNCIONARIO_PREFEITURA');
  return cats.includes(filter);
}

export default function HomePage() {
  const { socket } = useSocket();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  // Começa nulo: exibe apenas os botões de categorias até o usuário clicar em uma
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilterOption | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  // Mantém a conversa aberta separadamente para que trocar filtro na barra lateral não quebre o chat aberto
  const [activeConversation, setActiveConversation] =
    useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Card lateral fechado por padrão
  const [contactPanelOpen, setContactPanelOpen] = useState(false);
  const [newContactModalOpen, setNewContactModalOpen] = useState(false);
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);

  const activeConversationIdRef = useRef<string | null>(null);
  activeConversationIdRef.current = activeConversation?.id ?? null;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (
        window as unknown as { __gcActiveConversationId?: string | null }
      ).__gcActiveConversationId = activeConversation?.id ?? null;
    }
    return () => {
      if (typeof window !== 'undefined') {
        (
          window as unknown as { __gcActiveConversationId?: string | null }
        ).__gcActiveConversationId = null;
      }
    };
  }, [activeConversation?.id]);

  const selectedCategoryRef = useRef<CategoryFilterOption | null>(null);
  selectedCategoryRef.current = selectedCategory;

  const showArchivedRef = useRef<boolean>(false);
  showArchivedRef.current = showArchived;

  const abortControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef<number>(0);

  // Debounce da busca (250ms)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchConversations = useCallback(
    async (
      category: CategoryFilterOption,
      searchTerm: string,
      archived: boolean
    ) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const seq = ++requestSeqRef.current;

      setLoadingConversations(true);
      setLoadError(null);

      try {
        const params: Record<string, string> = {
          category,
        };
        if (searchTerm) params.search = searchTerm;
        if (archived) {
          params.status = 'ARQUIVADO';
          params.includeArchived = 'true';
        }

        const res = await api.get<{ conversations: Conversation[] }>(
          '/conversations',
          { params, signal: controller.signal }
        );

        if (seq !== requestSeqRef.current) return;
        setConversations(res.data.conversations);
      } catch (err) {
        if (axios.isCancel(err)) return;
        if (seq !== requestSeqRef.current) return;
        const msg = extractApiError(err, 'Erro ao carregar conversas.');
        setLoadError(msg);
      } finally {
        if (seq === requestSeqRef.current) {
          setLoadingConversations(false);
        }
      }
    },
    []
  );

  // Só busca conversas DEPOIS que o usuário clicar em uma categoria
  useEffect(() => {
    if (!selectedCategory) {
      abortControllerRef.current?.abort();
      setConversations([]);
      setLoadError(null);
      setLoadingConversations(false);
      return;
    }
    void fetchConversations(selectedCategory, debouncedSearch, showArchived);
  }, [selectedCategory, debouncedSearch, showArchived, fetchConversations]);

  // Cancela requisição em voo ao desmontar
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Carrega respostas rápidas uma única vez
  useEffect(() => {
    api
      .get<{ quickReplies: QuickReply[] }>('/settings/quick-replies')
      .then((res) => setQuickReplies(res.data.quickReplies))
      .catch(() => {});
  }, []);

  const fetchMessages = useCallback(async (conversationId: string) => {
    setLoadingMessages(true);
    try {
      const res = await api.get<{
        messages: Message[];
        hasMore: boolean;
        nextCursor: string | null;
      }>(`/conversations/${conversationId}/messages`, {
        params: { limit: 40 },
      });
      setMessages(res.data.messages);
      setHasMoreMessages(res.data.hasMore);
      setNextCursor(res.data.nextCursor);
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao carregar mensagens.'));
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  const handleLoadMoreMessages = async () => {
    const activeId = activeConversation?.id;
    if (!activeId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await api.get<{
        messages: Message[];
        hasMore: boolean;
        nextCursor: string | null;
      }>(`/conversations/${activeId}/messages`, {
        params: { limit: 40, cursor: nextCursor },
      });
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const uniqueOlder = res.data.messages.filter((m) => !existingIds.has(m.id));
        return [...uniqueOlder, ...prev];
      });
      setHasMoreMessages(res.data.hasMore);
      setNextCursor(res.data.nextCursor);
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao carregar mensagens anteriores.'));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSelectConversation = async (conv: Conversation) => {
    setActiveConversation(conv);
    await fetchMessages(conv.id);

    if (conv.unreadCount > 0) {
      try {
        const res = await api.post<{ conversation: Conversation }>(
          `/conversations/${conv.id}/read`
        );
        setActiveConversation(res.data.conversation);
        setConversations((prev) =>
          prev.map((c) => (c.id === conv.id ? res.data.conversation : c))
        );
      } catch {
        // ignore
      }
    }
  };

  // Sincronização em tempo real respeitando categoria/filtros ativos sem quebrar a conversa aberta
  useEffect(() => {
    if (!socket) return;

    const onMessageEvent = (payload: { conversationId: string; message: Message }) => {
      if (payload.conversationId === activeConversationIdRef.current) {
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === payload.message.id);
          if (exists) {
            return prev.map((m) =>
              m.id === payload.message.id ? payload.message : m
            );
          }
          return [...prev, payload.message];
        });
      }
    };

    const onConversationUpdated = (updated: Conversation) => {
      if (updated.id === activeConversationIdRef.current) {
        setActiveConversation(updated);
      }

      const activeCat = selectedCategoryRef.current;
      if (!activeCat) return;

      const isArchived = showArchivedRef.current;
      const matchesArchive = isArchived
        ? updated.status === 'ARQUIVADO'
        : updated.status !== 'ARQUIVADO';
      const matchesCat =
        matchesArchive && matchesActiveCategory(updated.contact, activeCat);

      setConversations((prev) => {
        const exists = prev.some((c) => c.id === updated.id);
        if (!matchesCat) {
          return exists ? prev.filter((c) => c.id !== updated.id) : prev;
        }
        const next = exists
          ? prev.map((c) => (c.id === updated.id ? updated : c))
          : [updated, ...prev];
        return [...next].sort(
          (a, b) =>
            new Date(b.lastMessageAt).getTime() -
            new Date(a.lastMessageAt).getTime()
        );
      });
    };

    const onContactUpdated = (updatedContact: Contact) => {
      setActiveConversation((prev) =>
        prev && prev.contactId === updatedContact.id
          ? { ...prev, contact: updatedContact }
          : prev
      );

      const activeCat = selectedCategoryRef.current;
      if (!activeCat) return;
      setConversations((prev) =>
        prev
          .map((c) =>
            c.contactId === updatedContact.id
              ? { ...c, contact: updatedContact }
              : c
          )
          .filter((c) => matchesActiveCategory(c.contact, activeCat))
      );
    };

    socket.on('message:new', onMessageEvent);
    socket.on('message:sent', onMessageEvent);
    socket.on('message:failed', onMessageEvent);
    socket.on('conversation:updated', onConversationUpdated);
    socket.on('contact:updated', onContactUpdated);

    return () => {
      socket.off('message:new', onMessageEvent);
      socket.off('message:sent', onMessageEvent);
      socket.off('message:failed', onMessageEvent);
      socket.off('conversation:updated', onConversationUpdated);
      socket.off('contact:updated', onContactUpdated);
    };
  }, [socket]);

  useEffect(() => {
    const handleOpenById = async (conversationId: string) => {
      try {
        const res = await api.get<{ conversation: Conversation }>(
          `/conversations/${conversationId}`
        );
        await handleSelectConversation(res.data.conversation);
      } catch {
        // ignore
      }
    };

    const onCustomOpen = (evt: Event) => {
      const detail = (evt as CustomEvent<{ conversationId?: string }>).detail;
      if (detail?.conversationId) {
        void handleOpenById(detail.conversationId);
      }
    };

    window.addEventListener('gc:open-conversation', onCustomOpen);

    // Suporta abrir conversa vinda de notificação de outra página (?openConversation=...)
    const params = new URLSearchParams(window.location.search);
    const openConv = params.get('openConversation');
    if (openConv) {
      void handleOpenById(openConv);
      window.history.replaceState({}, '', '/');
    }

    return () => {
      window.removeEventListener('gc:open-conversation', onCustomOpen);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const activeId = activeConversation?.id;
    if (!socket || !activeId) return;
    socket.emit('conversation:join', activeId);
    return () => {
      socket.emit('conversation:leave', activeId);
    };
  }, [socket, activeConversation?.id]);

  const handleSendMessage = async (conteudo: string) => {
    if (!activeConversation) return;
    const clientMessageId = `client-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const nowIso = new Date().toISOString();

    // Optimistic UI: exibe a mensagem instantaneamente com ícone de relógio (PENDING)
    const optimisticMsg: Message = {
      id: clientMessageId,
      conversationId: activeConversation.id,
      whatsappMessageId: clientMessageId,
      conteudo,
      tipo: 'TEXT',
      direcao: 'OUTBOUND',
      status: 'PENDING',
      timestamp: nowIso,
      createdAt: nowIso,
    };

    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const res = await whatsappApi.post<{
        message: Message;
        whatsappDelivered: boolean;
        deliveryNote?: string | null;
      }>(`/conversations/${activeConversation.id}/messages`, {
        conteudo,
        clientMessageId,
      });

      setMessages((prev) => {
        const withoutOptimistic = prev.filter((m) => m.id !== clientMessageId);
        if (withoutOptimistic.some((m) => m.id === res.data.message.id)) {
          return withoutOptimistic.map((m) =>
            m.id === res.data.message.id ? res.data.message : m
          );
        }
        return [...withoutOptimistic, res.data.message];
      });

      if (res.data.message.status === 'FAILED') {
        toast.error(res.data.deliveryNote || 'Falha no envio via WhatsApp.');
      } else if (!res.data.whatsappDelivered && res.data.deliveryNote) {
        toast.info(res.data.deliveryNote);
      }
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === clientMessageId ? { ...m, status: 'FAILED' } : m
        )
      );
      toast.error(extractApiError(err, 'Erro ao enviar mensagem.'));
      throw err;
    }
  };

  const handleForwardMessage = async (
    messageId: string,
    targetConversationId: string
  ) => {
    try {
      const res = await whatsappApi.post<{
        message: Message;
        whatsappDelivered: boolean;
        deliveryNote?: string | null;
      }>(`/conversations/${targetConversationId}/forward`, { messageId });

      if (res.data.message.status === 'FAILED') {
        toast.error(res.data.deliveryNote || 'Falha ao encaminhar via WhatsApp.');
      } else if (!res.data.whatsappDelivered && res.data.deliveryNote) {
        toast.info(res.data.deliveryNote);
      } else {
        toast.success('Mensagem encaminhada com sucesso.');
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao encaminhar mensagem.'));
      throw err;
    }
  };

  const handleCategoriesChange = async (
    contactId: string,
    categorias: ContactCategory[]
  ) => {
    try {
      const res = await api.patch<{ contact: Contact }>(
        `/contacts/${contactId}/category`,
        { categorias }
      );
      setActiveConversation((prev) =>
        prev && prev.contactId === contactId
          ? { ...prev, contact: res.data.contact }
          : prev
      );
      setConversations((prev) =>
        prev
          .map((c) =>
            c.contactId === contactId ? { ...c, contact: res.data.contact } : c
          )
          .filter((c) =>
            selectedCategory
              ? matchesActiveCategory(c.contact, selectedCategory)
              : false
          )
      );
      toast.success('Filtros do contato atualizados.');
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao atualizar filtros do contato.'));
    }
  };

  const handleStatusChange = async (
    conversationId: string,
    status: ConversationStatus
  ) => {
    try {
      const res = await api.patch<{ conversation: Conversation }>(
        `/conversations/${conversationId}/status`,
        { status }
      );
      setActiveConversation((prev) =>
        prev && prev.id === conversationId ? res.data.conversation : prev
      );
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === conversationId ? res.data.conversation : c
        );
        if (!showArchived && status === 'ARQUIVADO') {
          return updated.filter((c) => c.id !== conversationId);
        }
        return updated;
      });
      toast.success('Status atualizado.');
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao atualizar status.'));
    }
  };

  const handleMarkUnread = async (conversationId: string) => {
    try {
      const res = await api.post<{ conversation: Conversation }>(
        `/conversations/${conversationId}/unread`
      );
      setActiveConversation((prev) =>
        prev && prev.id === conversationId ? res.data.conversation : prev
      );
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? res.data.conversation : c))
      );
      toast.info('Marcada como não lida.');
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao atualizar conversa.'));
    }
  };

  const handleMarkRead = async (conversationId: string) => {
    try {
      const res = await api.post<{ conversation: Conversation }>(
        `/conversations/${conversationId}/read`
      );
      setActiveConversation((prev) =>
        prev && prev.id === conversationId ? res.data.conversation : prev
      );
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? res.data.conversation : c))
      );
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao atualizar conversa.'));
    }
  };

  const handleContactSaved = (updatedContact: Contact) => {
    setActiveConversation((prev) =>
      prev && prev.contactId === updatedContact.id
        ? { ...prev, contact: updatedContact }
        : prev
    );
    setConversations((prev) =>
      prev.map((c) =>
        c.contactId === updatedContact.id
          ? { ...c, contact: updatedContact }
          : c
      )
    );
  };

  const handleNewContactCreated = (newConv: Conversation) => {
    setActiveConversation(newConv);
    setMessages([]);
    setContactPanelOpen(false);
    if (
      selectedCategory &&
      matchesActiveCategory(newConv.contact, selectedCategory)
    ) {
      setConversations((prev) => [newConv, ...prev]);
    }
  };

  return (
    <AppShell>
      <div className="flex h-full w-full overflow-hidden">
        <div
          className={`${
            activeConversation ? 'hidden md:flex' : 'flex'
          } h-full w-full md:w-auto shrink-0`}
        >
          <ConversationList
            conversations={conversations}
            selectedId={activeConversation?.id ?? null}
            loading={loadingConversations}
            error={loadError}
            search={search}
            onSearchChange={setSearch}
            selectedCategory={selectedCategory}
            onSelectCategory={(cat) => {
              setSearch('');
              setShowArchived(false);
              setSelectedCategory(cat);
            }}
            onClearCategory={() => {
              setSearch('');
              setShowArchived(false);
              setSelectedCategory(null);
            }}
            onRefresh={() => {
              if (selectedCategory) {
                void fetchConversations(
                  selectedCategory,
                  debouncedSearch,
                  showArchived
                );
              }
            }}
            showArchived={showArchived}
            onToggleArchived={() => setShowArchived((v) => !v)}
            onSelect={(c) => void handleSelectConversation(c)}
            onOpenNewContact={() => setNewContactModalOpen(true)}
          />
        </div>

        <div
          className={`${
            activeConversation ? 'flex' : 'hidden md:flex'
          } h-full min-w-0 flex-1`}
        >
          <ChatArea
            conversation={activeConversation}
            messages={messages}
            loadingMessages={loadingMessages}
            hasMoreMessages={hasMoreMessages}
            loadingMore={loadingMore}
            onLoadMore={() => void handleLoadMoreMessages()}
            onSendMessage={handleSendMessage}
            onForwardMessage={handleForwardMessage}
            onCategoriesChange={handleCategoriesChange}
            onStatusChange={handleStatusChange}
            onMarkUnread={handleMarkUnread}
            onMarkRead={handleMarkRead}
            contactPanelOpen={contactPanelOpen}
            onToggleContactPanel={() => setContactPanelOpen((v) => !v)}
            onBackMobile={() => {
              setActiveConversation(null);
              setContactPanelOpen(false);
            }}
            quickReplies={quickReplies}
          />
        </div>

        {activeConversation && (
          <ContactCard
            contact={activeConversation.contact}
            conversationId={activeConversation.id}
            open={contactPanelOpen}
            onClose={() => setContactPanelOpen(false)}
            onSaved={handleContactSaved}
          />
        )}
      </div>

      <NewContactModal
        open={newContactModalOpen}
        onClose={() => setNewContactModalOpen(false)}
        onCreated={handleNewContactCreated}
      />
    </AppShell>
  );
}
