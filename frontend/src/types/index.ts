export type UserRole = 'ADMIN' | 'SUPERVISOR' | 'ATENDENTE';

export type ContactCategory = 'FUNCIONARIO_PREFEITURA' | 'CDHU' | 'OUTROS';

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
  email: string;
  perfil: UserRole;
}

export interface Contact {
  id: string;
  nome: string;
  telefone: string;
  categoria: ContactCategory;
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
  assignedUserId: string | null;
  contact: Contact;
  assignedUser?: {
    id: string;
    nome: string;
    email: string;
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
    email: string;
    perfil: UserRole;
  } | null;
}
