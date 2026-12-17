import { Contact, ContactCategory, ConversationStatus } from '@/types';

const VALID_CATEGORIES = new Set<ContactCategory>([
  'FUNCIONARIO_PREFEITURA',
  'CLT',
  'CDHU',
  'OUTROS',
]);

export function getContactCategories(
  contact: Pick<Contact, 'categoria' | 'categorias'>
): ContactCategory[] {
  let parsed: unknown = [];
  if (Array.isArray(contact.categorias)) {
    parsed = contact.categorias;
  } else if (typeof contact.categorias === 'string' && contact.categorias.trim()) {
    try {
      parsed = JSON.parse(contact.categorias);
    } catch {
      parsed = [];
    }
  }

  const list = Array.isArray(parsed)
    ? parsed.filter(
        (c): c is ContactCategory =>
          typeof c === 'string' && VALID_CATEGORIES.has(c as ContactCategory)
      )
    : [];

  if (list.length > 0) {
    return Array.from(new Set(list));
  }
  return [contact.categoria || 'OUTROS'];
}

export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('55')) {
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
  }
  if (digits.length === 12 && digits.startsWith('55')) {
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 8)}-${digits.slice(8)}`;
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  return phone;
}

export function applyCpfMask(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export function applyDateMask(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function formatConversationTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const isSameDay =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();

  if (isSameDay) {
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getDate() === yesterday.getDate() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getFullYear() === yesterday.getFullYear();

  if (isYesterday) return 'Ontem';

  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export function formatDateSeparator(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const isSameDay =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();
  if (isSameDay) return 'Hoje';

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getDate() === yesterday.getDate() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getFullYear() === yesterday.getFullYear();
  if (isYesterday) return 'Ontem';

  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function getCategoryMeta(categoria: ContactCategory) {
  switch (categoria) {
    case 'FUNCIONARIO_PREFEITURA':
      return {
        label: 'Funcionário',
        shortLabel: 'Funcionário',
        badgeClass: 'bg-blue-50/70 text-blue-700 border-blue-200/70',
      };
    case 'CLT':
      return {
        label: 'CLT',
        shortLabel: 'CLT',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      };
    case 'CDHU':
      return {
        label: 'CDHU',
        shortLabel: 'CDHU',
        badgeClass: 'bg-amber-50/80 text-amber-800 border-amber-200/70',
      };
    default:
      return {
        label: 'Outros',
        shortLabel: 'Outros',
        badgeClass: 'bg-gray-100 text-[#6B7280] border-[#E5E7EB]',
      };
  }
}

export function getStatusMeta(status: ConversationStatus) {
  switch (status) {
    case 'ABERTO':
      return { label: 'Aberto', className: 'bg-slate-50 text-slate-700 border-[#E5E7EB]' };
    case 'EM_ATENDIMENTO':
      return { label: 'Em atendimento', className: 'bg-blue-50/70 text-blue-700 border-blue-200/70' };
    case 'AGUARDANDO_RETORNO':
      return { label: 'Aguardando retorno', className: 'bg-amber-50/70 text-amber-800 border-amber-200/70' };
    case 'RESOLVIDO':
      return { label: 'Resolvido', className: 'bg-emerald-50/70 text-emerald-700 border-emerald-200/70' };
    case 'ARQUIVADO':
      return { label: 'Arquivado', className: 'bg-gray-100 text-[#6B7280] border-[#E5E7EB]' };
  }
}
