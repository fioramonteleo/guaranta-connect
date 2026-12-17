export type UserRole = 'ADMIN' | 'ATENDENTE' | 'SUPERVISOR';

export type ContactCategory =
  | 'FUNCIONARIO_PREFEITURA'
  | 'CLT'
  | 'CDHU'
  | 'OUTROS';

export type CategoryFilterOption =
  | 'ALL'
  | 'FUNCIONARIO'
  | 'CLT'
  | 'CDHU'
  | 'OUTROS';

export type ConversationStatus =
  | 'ABERTO'
  | 'EM_ATENDIMENTO'
  | 'AGUARDANDO_RETORNO'
  | 'RESOLVIDO'
  | 'ARQUIVADO';

export type WhatsAppConnectionState =
  | 'DISCONNECTED'
  | 'INITIALIZING'
  | 'WAITING_QR'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'ERROR';

export interface AuthUser {
  id: string;
  nome: string;
  username: string;
  email?: string | null;
  perfil: UserRole;
}

export interface ManagedUser {
  id: string;
  nome: string;
  username: string | null;
  email?: string | null;
  perfil: UserRole;
  ativo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ContactDivergence {
  id: string;
  contactId: string;
  conversationId: string;
  campo: 'cpf' | 'numero_conta' | 'data_nascimento' | string;
  valorAtual: string;
  valorSugerido: string;
  status: 'PENDENTE' | 'ACEITO' | 'DESCARTADO';
  createdAt: string;
}

export interface Contact {
  id: string;
  nome: string;
  telefone: string;
  categoria: ContactCategory;
  categorias?: string | ContactCategory[] | null;
  categoriaOrigem?: 'AUTO' | 'MANUAL';
  categoriaManual?: boolean;
  cpf: string | null;
  numeroConta: string | null;
  dataNascimento: string | null;
  matricula: string | null;
  setor: string | null;
  observacoes: string | null;
  arquivado: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  whatsappMessageId: string | null;
  conteudo: string;
  tipo: string;
  mediaUrl?: string | null;
  mediaMimeType?: string | null;
  mediaFileName?: string | null;
  direcao: 'INBOUND' | 'OUTBOUND' | 'SYSTEM';
  status: 'PENDING' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
  timestamp: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  contactId: string;
  status: ConversationStatus;
  unreadCount: number;
  lastMessageAt: string;
  lastAiCheckedAt?: string | null;
  assignedUserId: string | null;
  contact: Contact;
  assignedUser?: {
    id: string;
    nome: string;
    email?: string | null;
    perfil: UserRole;
  } | null;
  messages?: Message[];
}

export interface ConversationIndicators {
  total: number;
  unread: number;
  inProgress: number;
  resolved: number;
  archived: number;
}

export interface WhatsAppStatus {
  state: WhatsAppConnectionState;
  qrCode: string | null;
  connectedNumber: string | null;
  connectedName: string | null;
  lastConnectedAt: string | null;
  lastError: string | null;
  hasStoredSession: boolean;
}

export interface QuickReply {
  id: string;
  titulo: string;
  atalho: string;
  categoria: ContactCategory | null;
  conteudo: string;
  ativo: boolean;
}

export interface ExtractedContactData {
  numero_conta: string | null;
  cpf: string | null;
  data_nascimento: string | null;
  observacoes: string | null;
  conflitos: string[];
}

export interface AuditLogItem {
  id: string;
  acao: string;
  entidade: string;
  entidadeId: string | null;
  detalhes: string | null;
  ip: string | null;
  createdAt: string;
  user?: {
    id: string;
    nome: string;
    email?: string | null;
    perfil: UserRole;
  } | null;
}
