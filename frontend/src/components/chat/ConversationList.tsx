'use client';

import React from 'react';
import {
  Search,
  Plus,
  Archive,
  RefreshCw,
  X,
  MessageSquare,
  ArrowLeft,
  ChevronRight,
  Users,
  Building2,
  Home,
  Inbox,
} from 'lucide-react';
import { CategoryFilterOption, Conversation } from '@/types';
import {
  formatConversationTime,
  getCategoryMeta,
  getContactCategories,
} from '@/utils/formatters';
import { DefaultContactAvatar } from '@/components/ui/DefaultContactAvatar';

interface ConversationListProps {
  conversations: Conversation[];
  selectedId: string | null;
  loading: boolean;
  error: string | null;
  search: string;
  onSearchChange: (val: string) => void;
  selectedCategory: CategoryFilterOption | null;
  onSelectCategory: (cat: CategoryFilterOption) => void;
  onClearCategory: () => void;
  onRefresh: () => void;
  showArchived: boolean;
  onToggleArchived: () => void;
  onSelect: (conversation: Conversation) => void;
  onOpenNewContact: () => void;
}

const CATEGORY_ITEMS: Array<{
  key: CategoryFilterOption;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  {
    key: 'ALL',
    label: 'Todos',
    description: 'Visualizar todas as conversas',
    icon: Inbox,
  },
  {
    key: 'CDHU',
    label: 'CDHU',
    description: 'Parcelas e contas habitacionais',
    icon: Home,
  },
  {
    key: 'FUNCIONARIO',
    label: 'Funcionários',
    description: 'Servidores da Prefeitura',
    icon: Building2,
  },
  {
    key: 'OUTROS',
    label: 'Outros',
    description: 'Atendimentos gerais ao cidadão',
    icon: Users,
  },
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
  onClearCategory,
  onRefresh,
  showArchived,
  onToggleArchived,
  onSelect,
  onOpenNewContact,
}: ConversationListProps) {
  const activeCategoryItem = CATEGORY_ITEMS.find(
    (item) => item.key === selectedCategory
  );

  // Tela inicial da barra lateral: apenas os botões das categorias, sem exibir conversas
  if (!selectedCategory) {
    return (
      <section className="flex h-full w-full flex-col border-r border-[#d1d7db] bg-white md:w-[340px] lg:w-[360px] shrink-0">
        <div className="flex h-14 items-center justify-between border-b border-[#e9edef] bg-[#f0f2f5] px-4 shrink-0">
          <h1 className="text-[15px] font-semibold text-[#111b21]">
            Atendimentos
          </h1>

          <div className="flex items-center gap-1">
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

        <div className="px-4 py-3 border-b border-[#e9edef]">
          <p className="text-xs text-[#667781]">
            Selecione uma fila abaixo para abrir as conversas.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#e9edef]">
          {CATEGORY_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectCategory(item.key)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#f5f6f6]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-[#f0f2f5] text-[#54656f]">
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[14px] font-medium text-[#111b21]">
                      {item.label}
                    </span>
                    <span className="block truncate text-xs text-[#667781]">
                      {item.description}
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#8696a0]" />
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  // Após clicar em uma categoria: exibe as conversas da categoria escolhida
  return (
    <section className="flex h-full w-full flex-col border-r border-[#d1d7db] bg-white md:w-[340px] lg:w-[360px] shrink-0">
      {/* Cabeçalho com botão Voltar + nome da categoria + ações discretas */}
      <div className="flex h-14 items-center justify-between border-b border-[#e9edef] bg-[#f0f2f5] px-3 shrink-0">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onClearCategory}
            title="Voltar para categorias"
            aria-label="Voltar para categorias"
            className="rounded p-1.5 text-[#54656f] transition-colors hover:bg-[#e4e7ea] hover:text-[#111b21]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={2} />
          </button>
          <h1 className="truncate text-[15px] font-semibold text-[#111b21]">
            {activeCategoryItem?.label || 'Atendimentos'}
          </h1>
        </div>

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

      {/* Busca + Contador */}
      <div className="border-b border-[#e9edef] bg-white px-3 py-2.5 space-y-2 shrink-0">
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
            const cats = getContactCategories(conv.contact);
            const lastMsg = conv.messages?.[0];
            const hasUnread = conv.unreadCount > 0;
            const isUnanswered =
              lastMsg?.direcao === 'INBOUND' &&
              conv.status !== 'RESOLVIDO' &&
              conv.status !== 'ARQUIVADO';

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelect(conv)}
                className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors ${
                  isUnanswered
                    ? isSelected
                      ? 'bg-red-100 border-l-[3px] border-l-red-600'
                      : 'bg-red-50 hover:bg-red-100/80 border-l-[3px] border-l-red-500'
                    : isSelected
                    ? 'bg-[#f0f2f5]'
                    : 'bg-white hover:bg-[#f5f6f6]'
                }`}
              >
                <DefaultContactAvatar size="md" />

                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`truncate text-[14px] ${
                        isUnanswered
                          ? 'font-semibold text-red-950'
                          : hasUnread
                          ? 'font-semibold text-[#111b21]'
                          : 'font-normal text-[#111b21]'
                      }`}
                    >
                      {conv.contact.nome}
                    </span>
                    <span
                      className={`shrink-0 text-[11px] ${
                        isUnanswered
                          ? 'font-medium text-red-700'
                          : hasUnread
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
                        isUnanswered
                          ? 'font-medium text-red-900/80'
                          : hasUnread
                          ? 'font-medium text-[#3b4a54]'
                          : 'text-[#667781]'
                      }`}
                    >
                      {lastMsg
                        ? `${lastMsg.direcao === 'OUTBOUND' ? 'Você: ' : ''}${lastMsg.conteudo}`
                        : 'Sem mensagens'}
                    </p>

                    {hasUnread && (
                      <span
                        className={`inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white ${
                          isUnanswered ? 'bg-red-600' : 'bg-[#2563EB]'
                        }`}
                      >
                        {conv.unreadCount}
                      </span>
                    )}
                  </div>

                  {selectedCategory === 'ALL' && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {cats.map((c) => {
                        const meta = getCategoryMeta(c);
                        return (
                          <span
                            key={c}
                            className={`inline-block rounded border px-1.5 py-[1px] text-[10px] font-medium ${meta.badgeClass}`}
                          >
                            {meta.shortLabel}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}
