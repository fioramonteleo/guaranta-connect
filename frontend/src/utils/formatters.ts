import { ContactCategory, ConversationStatus } from '@/types';

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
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
        label: 'Funcionário Prefeitura',
        shortLabel: 'Funcionário',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
        avatarClass: 'bg-blue-100 text-blue-700',
        dotClass: 'bg-blue-600',
      };
    case 'CDHU':
      return {
        label: 'CDHU',
        shortLabel: 'CDHU',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        avatarClass: 'bg-amber-100 text-amber-800',
        dotClass: 'bg-amber-500',
      };
    default:
      return {
        label: 'Outros',
        shortLabel: 'Outros',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        avatarClass: 'bg-slate-200 text-slate-700',
        dotClass: 'bg-slate-500',
      };
  }
}

export function getStatusMeta(status: ConversationStatus) {
  switch (status) {
    case 'ABERTO':
      return { label: 'Aberto', className: 'bg-sky-50 text-sky-700 border-sky-200' };
    case 'EM_ATENDIMENTO':
      return { label: 'Em atendimento', className: 'bg-blue-50 text-blue-700 border-blue-200' };
    case 'AGUARDANDO_RETORNO':
      return {
        label: 'Aguardando retorno',
        className: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    case 'RESOLVIDO':
      return {
        label: 'Resolvido',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'ARQUIVADO':
      return { label: 'Arquivado', className: 'bg-slate-100 text-slate-600 border-slate-200' };
  }
}
