'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { ConversationList } from '@/components/chat/ConversationList';
import { ChatArea } from '@/components/chat/ChatArea';
import { ContactCard } from '@/components/contacts/ContactCard';
import { NewContactModal } from '@/components/contacts/NewContactModal';
import { api, extractApiError } from '@/services/api';
import { useSocket } from '@/contexts/SocketContext';
import {
  Contact,
  ContactCategory,
  Conversation,
  ConversationIndicators,
  ConversationStatus,
  Message,
  QuickReply,
} from '@/types';

const INITIAL_INDICATORS: ConversationIndicators = {
  total: 0,
  unread: 0,
  inProgress: 0,
  resolved: 0,
  archived: 0,
};

export default function HomePage() {
  const { socket } = useSocket();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [indicators, setIndicators] =
    useState<ConversationIndicators>(INITIAL_INDICATORS);
  const [loadingConversations, setLoadingConversations] = useState(true);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'TODOS' | ContactCategory>(
    'TODOS'
  );
  const [showArchived, setShowArchived] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const [contactPanelOpen, setContactPanelOpen] = useState(false);
  const [newContactModalOpen, setNewContactModalOpen] = useState(false);
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);

  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  // Debounce da pesquisa (300ms)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchConversations = useCallback(async () => {
    try {
      const params: Record<string, string> = {};
      if (debouncedSearch) params.search = debouncedSearch;
      if (categoryFilter !== 'TODOS') params.categoria = categoryFilter;
      if (showArchived) {
        params.status = 'ARQUIVADO';
        params.includeArchived = 'true';
      }

      const res = await api.get<{
        conversations: Conversation[];
        indicators: ConversationIndicators;
      }>('/conversations', { params });

      setConversations(res.data.conversations);
      setIndicators(res.data.indicators);
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao carregar conversas.'));
    } finally {
      setLoadingConversations(false);
    }
  }, [debouncedSearch, categoryFilter, showArchived]);

  useEffect(() => {
    void fetchConversations();
  }, [fetchConversations]);

  // Carrega respostas rápidas uma vez
  useEffect(() => {
    api
      .get<{ quickReplies: QuickReply[] }>('/settings/quick-replies')
      .then((res) => setQuickReplies(res.data.quickReplies))
      .catch(() => {
        // Silencioso; não bloqueia o chat
      });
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
      toast.error(extractApiError(err, 'Erro ao carregar histórico de mensagens.'));
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  const handleLoadMoreMessages = async () => {
    if (!selectedId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await api.get<{
        messages: Message[];
        hasMore: boolean;
        nextCursor: string | null;
      }>(`/conversations/${selectedId}/messages`, {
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
    setSelectedId(conv.id);
    await fetchMessages(conv.id);

    if (conv.unreadCount > 0) {
      try {
        const res = await api.post<{ conversation: Conversation }>(
          `/conversations/${conv.id}/read`
        );
        setConversations((prev) =>
          prev.map((c) => (c.id === conv.id ? res.data.conversation : c))
        );
      } catch {
        // ignore
      }
    }
  };

  // Eventos em tempo real via Socket.IO
  useEffect(() => {
    if (!socket) return;

    const onMessageEvent = (payload: { conversationId: string; message: Message }) => {
      if (payload.conversationId === selectedIdRef.current) {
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
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === updated.id);
        const next = exists
          ? prev.map((c) => (c.id === updated.id ? updated : c))
          : [updated, ...prev];
        return [...next].sort(
          (a, b) =>
            new Date(b.lastMessageAt).getTime() -
            new Date(a.lastMessageAt).getTime()
        );
      });
      void fetchConversations();
    };

    const onContactUpdated = (updatedContact: Contact) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.contactId === updatedContact.id
            ? { ...c, contact: updatedContact }
            : c
        )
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
  }, [socket, fetchConversations]);

  // Entra/sai da sala da conversa selecionada
  useEffect(() => {
    if (!socket || !selectedId) return;
    socket.emit('conversation:join', selectedId);
    return () => {
      socket.emit('conversation:leave', selectedId);
    };
  }, [socket, selectedId]);

  const selectedConversation =
    conversations.find((c) => c.id === selectedId) || null;

  const handleSendMessage = async (conteudo: string) => {
    if (!selectedConversation) return;
    const clientMessageId = `client-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const res = await api.post<{
        message: Message;
        whatsappDelivered: boolean;
        deliveryNote?: string | null;
      }>(`/conversations/${selectedConversation.id}/messages`, {
        conteudo,
        clientMessageId,
      });

      setMessages((prev) => {
        if (prev.some((m) => m.id === res.data.message.id)) return prev;
        return [...prev, res.data.message];
      });

      if (res.data.message.status === 'FAILED') {
        toast.error(
          res.data.deliveryNote || 'Falha no envio via WhatsApp. Mensagem salva localmente.'
        );
      } else if (!res.data.whatsappDelivered && res.data.deliveryNote) {
        toast.info(res.data.deliveryNote);
      }

      void fetchConversations();
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao enviar mensagem.'));
      throw err;
    }
  };

  const handleCategoryChange = async (
    contactId: string,
    categoria: ContactCategory
  ) => {
    try {
      const res = await api.patch<{ contact: Contact; conversation?: Conversation }>(
        `/contacts/${contactId}/category`,
        { categoria }
      );
      setConversations((prev) =>
        prev.map((c) =>
          c.contactId === contactId ? { ...c, contact: res.data.contact } : c
        )
      );
      toast.success('Categoria atualizada e salva.');
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao atualizar categoria.'));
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
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? res.data.conversation : c))
      );
      toast.success('Status da conversa atualizado.');
      void fetchConversations();
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao atualizar status.'));
    }
  };

  const handleMarkUnread = async (conversationId: string) => {
    try {
      const res = await api.post<{ conversation: Conversation }>(
        `/conversations/${conversationId}/unread`
      );
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? res.data.conversation : c))
      );
      toast.info('Conversa marcada como não lida.');
      void fetchConversations();
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao marcar como não lida.'));
    }
  };

  const handleMarkRead = async (conversationId: string) => {
    try {
      const res = await api.post<{ conversation: Conversation }>(
        `/conversations/${conversationId}/read`
      );
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? res.data.conversation : c))
      );
      void fetchConversations();
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao marcar como lida.'));
    }
  };

  const handleContactSaved = (updatedContact: Contact) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.contactId === updatedContact.id
          ? { ...c, contact: updatedContact }
          : c
      )
    );
  };

  const handleNewContactCreated = (newConv: Conversation) => {
    setConversations((prev) => [newConv, ...prev]);
    setSelectedId(newConv.id);
    setMessages([]);
    setContactPanelOpen(true);
    void fetchConversations();
  };

  return (
    <AppShell>
      <div className="flex h-full w-full overflow-hidden">
        {/* Coluna 1: Lista de conversas (oculta no mobile quando uma conversa está aberta) */}
        <div
          className={`${
            selectedId ? 'hidden md:flex' : 'flex'
          } h-full w-full md:w-auto shrink-0`}
        >
          <ConversationList
            conversations={conversations}
            indicators={indicators}
            selectedId={selectedId}
            loading={loadingConversations}
            search={search}
            onSearchChange={setSearch}
            categoryFilter={categoryFilter}
            onCategoryFilterChange={setCategoryFilter}
            showArchived={showArchived}
            onToggleArchived={() => setShowArchived((v) => !v)}
            onSelect={(c) => void handleSelectConversation(c)}
            onOpenNewContact={() => setNewContactModalOpen(true)}
          />
        </div>

        {/* Coluna 2: Área de Chat */}
        <div
          className={`${
            selectedId ? 'flex' : 'hidden md:flex'
          } h-full min-w-0 flex-1`}
        >
          <ChatArea
            conversation={selectedConversation}
            messages={messages}
            loadingMessages={loadingMessages}
            hasMoreMessages={hasMoreMessages}
            loadingMore={loadingMore}
            onLoadMore={() => void handleLoadMoreMessages()}
            onSendMessage={handleSendMessage}
            onCategoryChange={handleCategoryChange}
            onStatusChange={handleStatusChange}
            onMarkUnread={handleMarkUnread}
            onMarkRead={handleMarkRead}
            contactPanelOpen={contactPanelOpen}
            onToggleContactPanel={() => setContactPanelOpen((v) => !v)}
            onBackMobile={() => {
              setSelectedId(null);
              setContactPanelOpen(false);
            }}
            quickReplies={quickReplies}
          />
        </div>

        {/* Coluna 3: Card do Contato (retrátil) */}
        {selectedConversation && (
          <ContactCard
            contact={selectedConversation.contact}
            conversationId={selectedConversation.id}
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
