'use client';

import React from 'react';
import {
  Search,
  Plus,
  Archive,
  Inbox,
  Loader2,
  X,
} from 'lucide-react';
import {
  ContactCategory,
  Conversation,
  ConversationIndicators,
} from '@/types';
import {
  formatConversationTime,
  getCategoryMeta,
  getInitials,
} from '@/utils/formatters';

interface ConversationListProps {
  conversations: Conversation[];
  indicators: ConversationIndicators;
  selectedId: string | null;
  loading: boolean;
  search: string;
  onSearchChange: (val: string) => void;
  categoryFilter: 'TODOS' | ContactCategory;
  onCategoryFilterChange: (cat: 'TODOS' | ContactCategory) => void;
  showArchived: boolean;
  onToggleArchived: () => void;
  onSelect: (conversation: Conversation) => void;
  onOpenNewContact: () => void;
}

const FILTER_TABS: Array<{
  key: 'TODOS' | ContactCategory;
  label: string;
  activeClass: string;
}> = [
  {
    key: 'TODOS',
    label: 'TODOS',
    activeClass: 'bg-slate-900 text-white border-slate-900',
  },
  {
    key: 'FUNCIONARIO_PREFEITURA',
    label: 'FUNCIONÁRIO',
    activeClass: 'bg-blue-600 text-white border-blue-600',
  },
  {
    key: 'CDHU',
    label: 'CDHU',
    activeClass: 'bg-amber-500 text-white border-amber-500',
  },
  {
    key: 'OUTROS',
    label: 'OUTROS',
    activeClass: 'bg-slate-600 text-white border-slate-600',
  },
];

export function ConversationList({
  conversations,
  indicators,
  selectedId,
  loading,
  search,
  onSearchChange,
  categoryFilter,
  onCategoryFilterChange,
  showArchived,
  onToggleArchived,
  onSelect,
  onOpenNewContact,
}: ConversationListProps) {
  return (
    <section className="flex h-full w-full flex-col border-r border-slate-200 bg-white md:w-[320px] lg:w-[26%] lg:min-w-[300px] lg:max-w-[380px] shrink-0">
      {/* Topo da coluna */}
      <div className="border-b border-slate-200 px-4 pt-3.5 pb-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold tracking-tight text-slate-900">
              Guarantã Connect
            </h1>
            <p className="text-[11px] text-slate-500">
              Central de Atendimento • Guarantã – SP
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleArchived}
              title={showArchived ? 'Ver conversas ativas' : 'Ver conversas arquivadas'}
              className={`rounded-lg p-1.5 transition ${
                showArchived
                  ? 'bg-slate-200 text-slate-800'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
              }`}
            >
              <Archive className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenNewContact}
              title="Novo atendimento"
              className="rounded-lg bg-brand-600 p-1.5 text-white shadow-sm transition hover:bg-brand-700"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Indicadores discretos */}
        <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center">
          <div className="rounded-lg bg-slate-50 px-1.5 py-1 border border-slate-100">
            <span className="block text-xs font-semibold text-slate-800">
              {indicators.total}
            </span>
            <span className="block text-[10px] text-slate-500">Total</span>
          </div>
          <div className="rounded-lg bg-blue-50/70 px-1.5 py-1 border border-blue-100">
            <span className="block text-xs font-semibold text-blue-700">
              {indicators.unread}
            </span>
            <span className="block text-[10px] text-blue-600">Não lidas</span>
          </div>
          <div className="rounded-lg bg-amber-50/70 px-1.5 py-1 border border-amber-100">
            <span className="block text-xs font-semibold text-amber-700">
              {indicators.inProgress}
            </span>
            <span className="block text-[10px] text-amber-700">Atend.</span>
          </div>
          <div className="rounded-lg bg-emerald-50/70 px-1.5 py-1 border border-emerald-100">
            <span className="block text-xs font-semibold text-emerald-700">
              {indicators.resolved}
            </span>
            <span className="block text-[10px] text-emerald-700">Resolv.</span>
          </div>
        </div>

        {/* Campo de pesquisa inteligente */}
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar nome, telefone, CPF, conta ou matrícula..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-800 placeholder:text-slate-400 transition focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/15"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Filtros de categoria */}
        <div className="mt-2.5 flex flex-wrap gap-1">
          {FILTER_TABS.map((tab) => {
            const active = categoryFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onCategoryFilterChange(tab.key)}
                className={`rounded-md border px-2 py-1 text-[10px] font-semibold tracking-wide transition ${
                  active
                    ? tab.activeClass
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {showArchived && (
          <div className="mt-2 flex items-center justify-between rounded-md bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600">
            <span>Exibindo conversas arquivadas</span>
            <button
              type="button"
              onClick={onToggleArchived}
              className="font-medium text-brand-700 hover:underline"
            >
              Voltar
            </button>
          </div>
        )}
      </div>

      {/* Lista de conversas */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
            <span className="mt-2 text-xs">Carregando atendimentos...</span>
          </div>
        ) : conversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Inbox className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-700">
              Nenhuma conversa encontrada
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Ajuste os filtros ou a pesquisa para localizar um atendimento.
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
                className={`flex w-full items-start gap-3 px-4 py-3 text-left transition ${
                  isSelected
                    ? 'bg-brand-50/80 border-l-2 border-l-brand-600'
                    : hasUnread
                    ? 'bg-blue-50/25 hover:bg-slate-50'
                    : 'bg-white hover:bg-slate-50'
                }`}
              >
                {/* Avatar */}
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${cat.avatarClass}`}
                >
                  {getInitials(conv.contact.nome)}
                </div>

                {/* Conteúdo */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`truncate text-sm ${
                        hasUnread
                          ? 'font-semibold text-slate-900'
                          : 'font-medium text-slate-800'
                      }`}
                    >
                      {conv.contact.nome}
                    </span>
                    <span
                      className={`shrink-0 text-[11px] ${
                        hasUnread
                          ? 'font-semibold text-brand-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {formatConversationTime(conv.lastMessageAt)}
                    </span>
                  </div>

                  <p
                    className={`mt-0.5 truncate text-xs ${
                      hasUnread ? 'font-medium text-slate-700' : 'text-slate-500'
                    }`}
                  >
                    {lastMsg
                      ? `${lastMsg.direcao === 'OUTBOUND' ? 'Você: ' : ''}${lastMsg.conteudo}`
                      : 'Sem mensagens registradas'}
                  </p>

                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${cat.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${cat.dotClass}`} />
                      {cat.shortLabel}
                    </span>

                    {hasUnread && (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">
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
