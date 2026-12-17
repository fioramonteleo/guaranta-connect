'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { ConversationList } from '@/components/chat/ConversationList';
import { ChatArea } from '@/components/chat/ChatArea';
import { ContactCard } from '@/components/contacts/ContactCard';
import { NewContactModal } from '@/components/contacts/NewContactModal';
import { api, extractApiError } from '@/services/api';
import { useSocket } from '@/contexts/SocketContext';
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
  contactCategory: ContactCategory,
  filter: CategoryFilterOption
): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'FUNCIONARIO') return contactCategory === 'FUNCIONARIO_PREFEITURA';
  return contactCategory === filter;
}

export default function HomePage() {
  const { socket } = useSocket();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilterOption>('ALL');
  const [activeLoadedCategory, setActiveLoadedCategory] =
    useState<CategoryFilterOption | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Card lateral fechado por padrão
  const [contactPanelOpen, setContactPanelOpen] = useState(false);
  const [newContactModalOpen, setNewContactModalOpen] = useState(false);
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);

  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  const activeLoadedCategoryRef = useRef<CategoryFilterOption | null>(null);
  activeLoadedCategoryRef.current = activeLoadedCategory;

  const showArchivedRef = useRef<boolean>(false);
  showArchivedRef.current = showArchived;

  const abortControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef<number>(0);

  // Carregamento manual controlado pelo botão CARREGAR CONVERSAS
  const loadConversations = useCallback(
    async (overrideCategory?: CategoryFilterOption, overrideArchived?: boolean) => {
      const targetCategory = overrideCategory ?? selectedCategory;
      const targetArchived = overrideArchived ?? showArchived;

      // Cancela requisição anterior para evitar race conditions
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
          category: targetCategory,
        };
        if (search.trim()) params.search = search.trim();
        if (targetArchived) {
          params.status = 'ARQUIVADO';
          params.includeArchived = 'true';
        }

        const res = await api.get<{ conversations: Conversation[] }>(
          '/conversations',
          { params, signal: controller.signal }
        );

        // Ignora respostas antigas
        if (seq !== requestSeqRef.current) return;

        setConversations(res.data.conversations);
        setActiveLoadedCategory(targetCategory);
        setHasLoaded(true);
      } catch (err) {
        if (axios.isCancel(err)) return;
        if (seq !== requestSeqRef.current) return;
        const msg = extractApiError(err, 'Erro ao carregar conversas.');
        setLoadError(msg);
        toast.error(msg);
      } finally {
        if (seq === requestSeqRef.current) {
          setLoadingConversations(false);
        }
      }
    },
    [selectedCategory, search, showArchived]
  );

  // Carrega respostas rápidas (não carrega conversas!)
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

  // Sincronização em tempo real respeitando rigorosamente o filtro carregado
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
      const loadedCat = activeLoadedCategoryRef.current;
      // Não insere nada se o usuário ainda não clicou em Carregar Conversas
      if (!loadedCat) return;

      const isArchivedFilter = showArchivedRef.current;
      const matchesArchive = isArchivedFilter
        ? updated.status === 'ARQUIVADO'
        : updated.status !== 'ARQUIVADO';
      const matchesCat =
        matchesArchive && matchesActiveCategory(updated.contact.categoria, loadedCat);

      setConversations((prev) => {
        const exists = prev.some((c) => c.id === updated.id);
        if (!matchesCat) {
          // Remove se mudou de categoria ou status e não pertence mais ao filtro ativo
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
      const loadedCat = activeLoadedCategoryRef.current;
      setConversations((prev) => {
        const mapped = prev.map((c) =>
          c.contactId === updatedContact.id
            ? { ...c, contact: updatedContact }
            : c
        );
        if (!loadedCat) return mapped;
        return mapped.filter((c) =>
          matchesActiveCategory(c.contact.categoria, loadedCat)
        );
      });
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
          res.data.deliveryNote || 'Falha no envio via WhatsApp.'
        );
      } else if (!res.data.whatsappDelivered && res.data.deliveryNote) {
        toast.info(res.data.deliveryNote);
      }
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
      const res = await api.patch<{ contact: Contact }>(
        `/contacts/${contactId}/category`,
        { categoria }
      );
      setConversations((prev) =>
        prev.map((c) =>
          c.contactId === contactId ? { ...c, contact: res.data.contact } : c
        )
      );
      toast.success('Categoria atualizada.');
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
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? res.data.conversation : c))
      );
    } catch (err) {
      toast.error(extractApiError(err, 'Erro ao atualizar conversa.'));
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
    setHasLoaded(true);
    setActiveLoadedCategory((prev) => prev ?? 'ALL');
    setConversations((prev) => [newConv, ...prev]);
    setSelectedId(newConv.id);
    setMessages([]);
    setContactPanelOpen(false);
  };

  const handleToggleArchived = () => {
    const nextArchived = !showArchived;
    setShowArchived(nextArchived);
    if (hasLoaded) {
      void loadConversations(selectedCategory, nextArchived);
    }
  };

  return (
    <AppShell>
      <div className="flex h-full w-full overflow-hidden">
        <div
          className={`${
            selectedId ? 'hidden md:flex' : 'flex'
          } h-full w-full md:w-auto shrink-0`}
        >
          <ConversationList
            conversations={conversations}
            hasLoaded={hasLoaded}
            selectedId={selectedId}
            loading={loadingConversations}
            error={loadError}
            search={search}
            onSearchChange={setSearch}
            selectedCategory={selectedCategory}
            onSelectedCategoryChange={setSelectedCategory}
            onLoadConversations={() => void loadConversations()}
            showArchived={showArchived}
            onToggleArchived={handleToggleArchived}
            onSelect={(c) => void handleSelectConversation(c)}
            onOpenNewContact={() => setNewContactModalOpen(true)}
          />
        </div>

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
