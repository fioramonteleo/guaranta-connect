'use client';

import React from 'react';
import {
  Search,
  Plus,
  Archive,
  RefreshCw,
  X,
  MessageSquare,
} from 'lucide-react';
import { CategoryFilterOption, Conversation } from '@/types';
import {
  formatConversationTime,
  getCategoryMeta,
} from '@/utils/formatters';
import { DefaultContactAvatar } from '@/components/ui/DefaultContactAvatar';

interface ConversationListProps {
  conversations: Conversation[];
  selectedId: string | null;
  loading: boolean;
  error: string | null;
  search: string;
  onSearchChange: (val: string) => void;
  selectedCategory: CategoryFilterOption;
  onSelectCategory: (cat: CategoryFilterOption) => void;
  onRefresh: () => void;
  showArchived: boolean;
  onToggleArchived: () => void;
  onSelect: (conversation: Conversation) => void;
  onOpenNewContact: () => void;
}

const CATEGORY_BUTTONS: Array<{ key: CategoryFilterOption; label: string }> = [
  { key: 'ALL', label: 'Todos' },
  { key: 'CDHU', label: 'CDHU' },
  { key: 'FUNCIONARIO', label: 'Funcionários' },
  { key: 'CLT', label: 'CLT' },
  { key: 'OUTROS', label: 'Outros' },
];

export function ConversationList({
  conversations,
  selectedId,
  loading,
  error,
  search,
  onSearchChange,
  selectedCategory,
  onSelectCategory,
  onRefresh,
  showArchived,
  onToggleArchived,
  onSelect,
  onOpenNewContact,
}: ConversationListProps) {
  return (
    <section className="flex h-full w-full flex-col border-r border-[#d1d7db] bg-white md:w-[340px] lg:w-[360px] shrink-0">
      {/* Topo estilo WhatsApp Web */}
      <div className="flex h-14 items-center justify-between border-b border-[#e9edef] bg-[#f0f2f5] px-4 shrink-0">
        <h1 className="text-[15px] font-semibold text-[#111b21]">
          Atendimentos
        </h1>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            title="Atualizar conversas"
            aria-label="Atualizar conversas"
            className="rounded p-1.5 text-[#54656f] transition-colors hover:bg-[#e4e7ea] hover:text-[#111b21] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
              strokeWidth={1.75}
            />
          </button>

          <button
            type="button"
            onClick={onToggleArchived}
            title={showArchived ? 'Ver conversas ativas' : 'Ver arquivadas'}
            aria-label={showArchived ? 'Ver conversas ativas' : 'Ver arquivadas'}
            className={`rounded p-1.5 transition-colors ${
              showArchived
                ? 'bg-[#d9e2ec] text-[#111b21]'
                : 'text-[#54656f] hover:bg-[#e4e7ea] hover:text-[#111b21]'
            }`}
          >
            <Archive className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={onOpenNewContact}
            title="Novo atendimento"
            aria-label="Novo atendimento"
            className="rounded p-1.5 text-[#54656f] transition-colors hover:bg-[#e4e7ea] hover:text-[#111b21]"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* Busca + Filtros rápidos por botão */}
      <div className="border-b border-[#e9edef] bg-white px-3 py-2.5 space-y-2.5 shrink-0">
        {/* Campo de busca estilo WhatsApp */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#54656f]" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar nome, telefone ou CPF..."
            className="w-full rounded-md bg-[#f0f2f5] py-1.5 pl-9 pr-8 text-[13px] text-[#111b21] placeholder:text-[#667781] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#54656f] hover:text-[#111b21]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Botões rápidos de categoria (carregamento instantâneo) */}
        <div
          role="tablist"
          aria-label="Filtrar conversas por categoria"
          className="flex flex-wrap gap-1.5"
        >
          {CATEGORY_BUTTONS.map((btn) => {
            const isActive = selectedCategory === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectCategory(btn.key)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-[#f0f2f5] text-[#54656f] hover:bg-[#e4e7ea] hover:text-[#111b21]'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        {/* Contador exato */}
        <div className="flex items-center justify-between text-[11px] text-[#667781] px-0.5">
          <span>
            {loading
              ? 'Carregando conversas...'
              : `${conversations.length} ${
                  conversations.length === 1
                    ? 'conversa encontrada'
                    : 'conversas encontradas'
                }`}
          </span>
          {showArchived && (
            <span className="font-medium text-[#111b21]">Arquivadas</span>
          )}
        </div>
      </div>

      {/* Lista de conversas */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#e9edef]">
        {loading && conversations.length === 0 ? (
          /* Skeleton discreto */
          <div className="divide-y divide-[#e9edef]">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="flex items-center gap-3 px-3.5 py-3 animate-pulse">
                <div className="h-10 w-10 shrink-0 rounded-full bg-[#e9edef]" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex justify-between gap-4">
                    <div className="h-3.5 w-32 rounded bg-[#e9edef]" />
                    <div className="h-3 w-10 rounded bg-[#e9edef]" />
                  </div>
                  <div className="h-3 w-48 rounded bg-[#f0f2f5]" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-xs text-red-600">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="mt-3 rounded border border-[#d1d7db] bg-white px-3 py-1.5 text-xs font-medium text-[#111b21] hover:bg-[#f0f2f5]"
            >
              Tentar novamente
            </button>
          </div>
        ) : conversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <MessageSquare
              className="h-7 w-7 text-[#8696a0] mb-2"
              strokeWidth={1.5}
            />
            <p className="text-xs font-medium text-[#3b4a54]">
              Nenhuma conversa encontrada nesta categoria
            </p>
            {search && (
              <p className="mt-1 text-[11px] text-[#667781]">
                Tente limpar ou ajustar o termo de busca.
              </p>
            )}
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
                className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors ${
                  isSelected
                    ? 'bg-[#f0f2f5]'
                    : 'bg-white hover:bg-[#f5f6f6]'
                }`}
              >
                <DefaultContactAvatar size="md" />

                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`truncate text-[14px] text-[#111b21] ${
                        hasUnread ? 'font-semibold' : 'font-normal'
                      }`}
                    >
                      {conv.contact.nome}
                    </span>
                    <span
                      className={`shrink-0 text-[11px] ${
                        hasUnread
                          ? 'font-medium text-[#2563EB]'
                          : 'text-[#667781]'
                      }`}
                    >
                      {formatConversationTime(conv.lastMessageAt)}
                    </span>
                  </div>

                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <p
                      className={`truncate text-[13px] ${
                        hasUnread
                          ? 'font-medium text-[#3b4a54]'
                          : 'text-[#667781]'
                      }`}
                    >
                      {lastMsg
                        ? `${lastMsg.direcao === 'OUTBOUND' ? 'Você: ' : ''}${lastMsg.conteudo}`
                        : 'Sem mensagens'}
                    </p>

                    {hasUnread && (
                      <span className="inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-[#2563EB] px-1 text-[10px] font-semibold text-white">
                        {conv.unreadCount}
                      </span>
                    )}
                  </div>

                  <div className="mt-1">
                    <span
                      className={`inline-block rounded border px-1.5 py-[1px] text-[10px] font-medium ${cat.badgeClass}`}
                    >
                      {cat.shortLabel}
                    </span>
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
