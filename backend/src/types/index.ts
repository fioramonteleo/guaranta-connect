import { Request } from 'express';

export type UserRole = 'ADMIN' | 'ATENDENTE' | 'SUPERVISOR';

export type ContactCategory = 'FUNCIONARIO_PREFEITURA' | 'CLT' | 'CDHU' | 'OUTROS';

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

export interface AuthUserPayload {
  id: string;
  nome: string;
  username: string;
  email?: string | null;
  perfil: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUserPayload;
}
