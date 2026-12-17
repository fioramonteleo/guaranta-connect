'use client';

import React from 'react';
import {
  Search,
  Plus,
  Archive,
  MessageSquare,
  Loader2,
  X,
  RefreshCw,
} from 'lucide-react';
import { CategoryFilterOption, Conversation } from '@/types';
import {
  formatConversationTime,
  getCategoryMeta,
} from '@/utils/formatters';
import { DefaultContactAvatar } from '@/components/ui/DefaultContactAvatar';

interface ConversationListProps {
  conversations: Conversation[];
  hasLoaded: boolean;
  selectedId: string | null;
  loading: boolean;
  error: string | null;
  search: string;
  onSearchChange: (val: string) => void;
  selectedCategory: CategoryFilterOption;
  onSelectedCategoryChange: (cat: CategoryFilterOption) => void;
  onLoadConversations: () => void;
  showArchived: boolean;
  onToggleArchived: () => void;
  onSelect: (conversation: Conversation) => void;
  onOpenNewContact: () => void;
}

export function ConversationList({
  conversations,
  hasLoaded,
  selectedId,
  loading,
  error,
  search,
  onSearchChange,
  selectedCategory,
  onSelectedCategoryChange,
  onLoadConversations,
  showArchived,
  onToggleArchived,
  onSelect,
  onOpenNewContact,
}: ConversationListProps) {
  return (
    <section className="flex h-full w-full flex-col border-r border-[#E5E7EB] bg-white md:w-[320px] lg:w-[26%] lg:min-w-[300px] lg:max-w-[360px] shrink-0">
      {/* Cabeçalho minimalista */}
      <div className="border-b border-[#E5E7EB] px-4 py-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-sm font-semibold tracking-tight text-[#1F2937]">
            Atendimentos
          </h1>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleArchived}
              title={showArchived ? 'Voltar para ativas' : 'Conversas arquivadas'}
              className={`rounded-lg p-1.5 transition ${
                showArchived
                  ? 'bg-[#F3F4F6] text-[#1F2937]'
                  : 'text-[#6B7280] hover:bg-[#F8FAFC] hover:text-[#1F2937]'
              }`}
            >
              <Archive className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={onOpenNewContact}
              title="Novo atendimento"
              className="rounded-lg border border-[#E5E7EB] bg-white p-1.5 text-[#1F2937] transition hover:bg-[#F8FAFC]"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Seletor compacto de categoria + Botão CARREGAR CONVERSAS */}
        <div className="space-y-2">
          <select
            aria-label="Selecionar categoria"
            value={selectedCategory}
            onChange={(e) =>
              onSelectedCategoryChange(e.target.value as CategoryFilterOption)
            }
            className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="ALL">Todos</option>
            <option value="FUNCIONARIO">Funcionário</option>
            <option value="CLT">CLT</option>
            <option value="CDHU">CDHU</option>
            <option value="OUTROS">Outros</option>
          </select>

          <button
            type="button"
            onClick={onLoadConversations}
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-medium tracking-wide text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Carregando...
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                CARREGAR CONVERSAS
              </>
            )}
          </button>
        </div>

        {/* Pesquisa discreta (habilitada após carregar ou para filtrar na consulta) */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onLoadConversations();
            }}
            placeholder="Filtrar por nome, telefone, CPF ou conta..."
            className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] py-1.5 pl-8 pr-7 text-xs text-[#1F2937] placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#1F2937]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {hasLoaded && !loading && (
          <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
            <span>
              {conversations.length}{' '}
              {conversations.length === 1
                ? 'conversa encontrada'
                : 'conversas encontradas'}
            </span>
            {showArchived && (
              <span className="font-medium text-[#1F2937]">Arquivadas</span>
            )}
          </div>
        )}
      </div>

      {/* Corpo da lista */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#E5E7EB]/70">
        {!hasLoaded && !loading ? (
          <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#F8FAFC] text-[#6B7280] border border-[#E5E7EB]">
              <MessageSquare className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <p className="max-w-[230px] text-xs leading-relaxed text-[#6B7280]">
              Selecione uma categoria e clique em Carregar Conversas para
              visualizar os atendimentos.
            </p>
          </div>
        ) : loading ? (
          <div className="flex flex-col items-center justify-center py-14 text-[#6B7280]">
            <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
            <span className="mt-2 text-xs">Consultando atendimentos...</span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-xs text-red-600">{error}</p>
            <button
              type="button"
              onClick={onLoadConversations}
              className="mt-3 rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-xs font-medium text-[#1F2937] hover:bg-[#F8FAFC]"
            >
              Tentar novamente
            </button>
          </div>
        ) : conversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <p className="text-xs font-medium text-[#1F2937]">
              Nenhuma conversa encontrada
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Não há atendimentos para a categoria ou filtro selecionado.
            </p>
          </div>
        ) : (
          conversations.map((conv) => {
            const isSelected = conv.id === selectedId;
            const cat = getCategoryMeta(conv.contact.categoria);
            const lastMsg = conv.messages?.[0];
            const hasUnread = conv.unreadCount > 0;

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelect(conv)}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                  isSelected
                    ? 'bg-[#F3F4F6]'
                    : 'bg-white hover:bg-[#F8FAFC]'
                }`}
              >
                <DefaultContactAvatar size="md" />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`truncate text-sm ${
                        hasUnread
                          ? 'font-semibold text-[#1F2937]'
                          : 'font-medium text-[#1F2937]'
                      }`}
                    >
                      {conv.contact.nome}
                    </span>
                    <span className="shrink-0 text-[11px] text-[#6B7280]">
                      {formatConversationTime(conv.lastMessageAt)}
                    </span>
                  </div>

                  <p className="mt-0.5 truncate text-xs text-[#6B7280]">
                    {lastMsg
                      ? `${lastMsg.direcao === 'OUTBOUND' ? 'Você: ' : ''}${lastMsg.conteudo}`
                      : 'Sem mensagens'}
                  </p>

                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${cat.badgeClass}`}
                    >
                      {cat.shortLabel}
                    </span>

                    {hasUnread && (
                      <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#2563EB] px-1 text-[10px] font-medium text-white">
                        {conv.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}
