import { WhatsAppConnectionState } from '../types';

export interface WhatsAppStatusSnapshot {
  state: WhatsAppConnectionState;
  qrCode: string | null;
  connectedNumber: string | null;
  connectedName: string | null;
  lastConnectedAt: string | null;
  lastError: string | null;
  hasStoredSession: boolean;
}

export interface IncomingWhatsAppMessage {
  whatsappMessageId: string;
  phone: string;
  whatsappJid: string;
  pushName: string | null;
  content: string;
  timestamp: Date;
}

export interface IWhatsAppProvider {
  getStatus(): WhatsAppStatusSnapshot;
  connect(): Promise<void>;
  disconnect(clearSession?: boolean): Promise<void>;
  refreshQr(): Promise<void>;
  sendTextMessage(
    phone: string,
    text: string,
    whatsappJid?: string | null
  ): Promise<{ whatsappMessageId: string }>;
  onIncomingMessage(handler: (msg: IncomingWhatsAppMessage) => Promise<void>): void;
}
