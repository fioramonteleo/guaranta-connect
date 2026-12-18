import fs from 'fs';
import path from 'path';
import makeWASocket, {
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  WASocket,
  WAMessage,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { socketManager } from '../sockets/socketManager';
import { WhatsAppConnectionState } from '../types';
import {
  IncomingWhatsAppMessage,
  IWhatsAppProvider,
  WhatsAppStatusSnapshot,
} from './whatsappProvider';
import {
  clearPrismaSession,
  hasStoredPrismaSession,
  usePrismaAuthState,
} from './prismaAuthState';

class BaileysWhatsAppService implements IWhatsAppProvider {
  private sock: WASocket | null = null;
  private state: WhatsAppConnectionState = 'DISCONNECTED';
  private qrCode: string | null = null;
  private connectedNumber: string | null = null;
  private connectedName: string | null = null;
  private lastConnectedAt: string | null = null;
  private lastError: string | null = null;

  private isConnecting = false;
  private manualDisconnect = false;
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private incomingHandler: ((msg: IncomingWhatsAppMessage) => Promise<void>) | null = null;
  private cachedHasSession = false;
  private resolvedJidCache = new Map<string, string>();

  public onIncomingMessage(handler: (msg: IncomingWhatsAppMessage) => Promise<void>): void {
    this.incomingHandler = handler;
  }

  public hasStoredSession(): boolean {
    return this.cachedHasSession;
  }

  public getStatus(): WhatsAppStatusSnapshot {
    return {
      state: this.state,
      qrCode: this.state === 'WAITING_QR' ? this.qrCode : null,
      connectedNumber: this.connectedNumber,
      connectedName: this.connectedName,
      lastConnectedAt: this.lastConnectedAt,
      lastError: this.lastError,
      hasStoredSession: this.hasStoredSession(),
    };
  }

  private updateState(
    nextState: WhatsAppConnectionState,
    extra?: { qrCode?: string | null; lastError?: string | null }
  ): void {
    this.state = nextState;
    if (extra && 'qrCode' in extra) {
      this.qrCode = extra.qrCode ?? null;
    }
    if (extra && 'lastError' in extra) {
      this.lastError = extra.lastError ?? null;
    }
    const snapshot = this.getStatus();
    // Nunca envia QR Code para usuários comuns (sala global) — apenas para admins
    socketManager.emit('whatsapp:status', { ...snapshot, qrCode: null });
    socketManager.emitToAdmins('whatsapp:status', snapshot);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private cleanupSocket(): void {
    if (!this.sock) return;
    try {
      this.sock.ev.removeAllListeners('connection.update');
      this.sock.ev.removeAllListeners('creds.update');
      this.sock.ev.removeAllListeners('messages.upsert');
      this.sock.end(undefined);
    } catch {
      // ignore cleanup errors
    } finally {
      this.sock = null;
    }
  }

  public async connect(): Promise<void> {
    if (this.isConnecting || this.state === 'CONNECTED') {
      logger.info('Conexão WhatsApp já está ativa ou em inicialização.');
      return;
    }

    this.isConnecting = true;
    this.manualDisconnect = false;
    this.clearReconnectTimer();
    this.cleanupSocket();

    try {
      this.updateState('INITIALIZING', { qrCode: null, lastError: null });

      const { state, saveCreds } = await usePrismaAuthState();
      this.cachedHasSession = true;
      let version: [number, number, number] | undefined;
      try {
        const latest = await fetchLatestBaileysVersion();
        version = latest.version;
      } catch {
        logger.warn('Não foi possível obter a versão mais recente do Baileys; usando padrão.');
      }

      const baileysLogger = pino({ level: 'silent' });

      const sock = makeWASocket({
        auth: state,
        version,
        logger: baileysLogger,
        printQRInTerminal: false,
        browser: ['Guarantã Connect', 'Chrome', '1.0.0'],
        syncFullHistory: false,
        markOnlineOnConnect: false,
      });

      this.sock = sock;

      sock.ev.on('creds.update', async () => {
        try {
          await saveCreds();
        } catch (err) {
          logger.error({ err }, 'Erro ao salvar credenciais do WhatsApp');
        }
      });

      sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          this.isConnecting = false;
          this.updateState('WAITING_QR', { qrCode: qr, lastError: null });
          socketManager.emitToAdmins('whatsapp:qr', { qrCode: qr });
        }

        if (connection === 'connecting') {
          this.updateState('CONNECTING', { qrCode: null, lastError: null });
        }

        if (connection === 'open') {
          this.isConnecting = false;
          this.reconnectAttempts = 0;
          const jid = sock.user?.id || '';
          const number = jid.split(':')[0]?.split('@')[0] || null;
          this.connectedNumber = number;
          this.connectedName = sock.user?.name || 'Conta Institucional Guarantã';
          this.lastConnectedAt = new Date().toISOString();
          this.updateState('CONNECTED', { qrCode: null, lastError: null });
          socketManager.emit('whatsapp:connected', this.getStatus());
          logger.info('WhatsApp conectado com sucesso');
        }

        if (connection === 'close') {
          this.isConnecting = false;
          const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } })?.output
            ?.statusCode;
          const isLoggedOut = statusCode === DisconnectReason.loggedOut;

          if (this.manualDisconnect) {
            this.connectedNumber = null;
            this.connectedName = null;
            this.updateState('DISCONNECTED', { qrCode: null, lastError: null });
            socketManager.emit('whatsapp:disconnected', this.getStatus());
            return;
          }

          if (isLoggedOut) {
            logger.warn('Sessão WhatsApp encerrada pelo dispositivo (loggedOut).');
            void this.clearAuthFiles();
            this.connectedNumber = null;
            this.connectedName = null;
            this.updateState('DISCONNECTED', {
              qrCode: null,
              lastError: 'Sessão encerrada no aparelho. Conecte novamente escaneando o QR Code.',
            });
            socketManager.emit('whatsapp:disconnected', this.getStatus());
            return;
          }

          // Reconexão automática com backoff exponencial
          this.reconnectAttempts += 1;
          if (this.reconnectAttempts <= 6) {
            const delayMs = Math.min(3000 * Math.pow(2, this.reconnectAttempts - 1), 30000);
            this.updateState('RECONNECTING', {
              qrCode: null,
              lastError: `Conexão interrompida. Tentando reconectar (${this.reconnectAttempts}/6)...`,
            });
            this.clearReconnectTimer();
            this.reconnectTimer = setTimeout(() => {
              void this.connect();
            }, delayMs);
          } else {
            this.updateState('ERROR', {
              qrCode: null,
              lastError: 'Não foi possível restabelecer a conexão com o WhatsApp após múltiplas tentativas.',
            });
            socketManager.emit('whatsapp:disconnected', this.getStatus());
          }
        }
      });

      sock.ev.on('messages.upsert', async (event) => {
        if (event.type !== 'notify' && event.type !== 'append') return;
        for (const msg of event.messages) {
          await this.handleRawMessage(msg);
        }
      });
    } catch (err) {
      this.isConnecting = false;
      logger.error({ err }, 'Erro ao inicializar cliente Baileys');
      this.updateState('ERROR', {
        qrCode: null,
        lastError:
          err instanceof Error
            ? `Falha ao inicializar WhatsApp: ${err.message}`
            : 'Falha ao inicializar conexão WhatsApp.',
      });
    }
  }

  private extractMessageMeta(msg: WAMessage): {
    content: string;
    tipo: 'TEXT' | 'AUDIO' | 'IMAGE' | 'DOCUMENT';
    mediaMimeType?: string | null;
    mediaFileName?: string | null;
    hasMedia: boolean;
  } | null {
    const m = msg.message;
    if (!m) return null;
    if (m.conversation) return { content: m.conversation, tipo: 'TEXT', hasMedia: false };
    if (m.extendedTextMessage?.text) {
      return { content: m.extendedTextMessage.text, tipo: 'TEXT', hasMedia: false };
    }
    if (m.audioMessage) {
      return {
        content: '[Áudio recebido]',
        tipo: 'AUDIO',
        mediaMimeType: m.audioMessage.mimetype || 'audio/ogg; codecs=opus',
        hasMedia: true,
      };
    }
    if (m.imageMessage) {
      return {
        content: m.imageMessage.caption || '[Imagem recebida]',
        tipo: 'IMAGE',
        mediaMimeType: m.imageMessage.mimetype || 'image/jpeg',
        hasMedia: true,
      };
    }
    if (m.documentMessage) {
      return {
        content: m.documentMessage.fileName || '[Documento recebido]',
        tipo: 'DOCUMENT',
        mediaMimeType: m.documentMessage.mimetype || 'application/octet-stream',
        mediaFileName: m.documentMessage.fileName || 'documento',
        hasMedia: true,
      };
    }
    if (m.videoMessage?.caption) {
      return { content: `[Vídeo] ${m.videoMessage.caption}`, tipo: 'TEXT', hasMedia: false };
    }
    if (m.videoMessage) return { content: '[Vídeo recebido]', tipo: 'TEXT', hasMedia: false };
    return null;
  }

  private async handleRawMessage(msg: WAMessage): Promise<void> {
    try {
      if (!msg.key) return;
      const isFromMe = Boolean(msg.key.fromMe);
      const remoteJid = msg.key.remoteJid || '';
      if (
        !remoteJid ||
        remoteJid.endsWith('@g.us') ||
        remoteJid === 'status@broadcast'
      ) {
        return;
      }

      const meta = this.extractMessageMeta(msg);
      if (!meta || !meta.content.trim()) return;

      const altJid = (msg.key as { remoteJidAlt?: string }).remoteJidAlt || '';
      const phoneSourceJid =
        remoteJid.endsWith('@lid') && altJid.endsWith('@s.whatsapp.net')
          ? altJid
          : remoteJid;

      const phone = phoneSourceJid.split('@')[0].split(':')[0].replace(/\D/g, '');
      if (!phone) return;

      const preferredReplyJid =
        altJid.endsWith('@s.whatsapp.net') ? altJid : remoteJid;

      let mediaUrl: string | null = null;
      if (meta.hasMedia && this.sock) {
        try {
          const buffer = (await downloadMediaMessage(
            msg,
            'buffer',
            {},
            {
              logger: pino({ level: 'silent' }),
              reuploadRequest: this.sock.updateMediaMessage,
            }
          )) as Buffer;

          // Limite de 4 MB para manter o banco leve e rápido
          if (buffer && buffer.length > 0 && buffer.length <= 4 * 1024 * 1024) {
            const mime = (meta.mediaMimeType || 'application/octet-stream').split(';')[0];
            mediaUrl = `data:${mime};base64,${buffer.toString('base64')}`;
          }
        } catch (mediaErr) {
          logger.warn({ err: mediaErr }, 'Não foi possível baixar mídia recebida do WhatsApp');
        }
      }

      const whatsappMessageId = msg.key.id || `wa-${Date.now()}-${Math.random()}`;
      const tsSeconds = Number(msg.messageTimestamp || Math.floor(Date.now() / 1000));

      if (this.incomingHandler) {
        await this.incomingHandler({
          whatsappMessageId,
          phone,
          whatsappJid: preferredReplyJid,
          pushName: isFromMe ? null : msg.pushName || null,
          fromMe: isFromMe,
          content: meta.content.trim(),
          tipo: meta.tipo,
          mediaUrl,
          mediaMimeType: meta.mediaMimeType ?? null,
          mediaFileName: meta.mediaFileName ?? null,
          timestamp: new Date(tsSeconds * 1000),
        });
      }
    } catch (err) {
      logger.error({ err }, 'Erro ao processar mensagem do WhatsApp');
    }
  }

  public async refreshQr(): Promise<void> {
    this.manualDisconnect = true;
    this.clearReconnectTimer();
    this.cleanupSocket();
    this.isConnecting = false;
    await this.clearAuthFiles();
    this.connectedNumber = null;
    this.connectedName = null;
    await this.connect();
  }

  public async disconnect(clearSession = true): Promise<void> {
    this.manualDisconnect = true;
    this.clearReconnectTimer();
    this.isConnecting = false;

    if (this.sock) {
      try {
        if (clearSession && this.state === 'CONNECTED') {
          await this.sock.logout();
        }
      } catch {
        // ignore logout error if socket already closed
      }
      this.cleanupSocket();
    }

    if (clearSession) {
      await this.clearAuthFiles();
    }

    this.connectedNumber = null;
    this.connectedName = null;
    this.updateState('DISCONNECTED', { qrCode: null, lastError: null });
    socketManager.emit('whatsapp:disconnected', this.getStatus());
  }

  private async clearAuthFiles(): Promise<void> {
    this.cachedHasSession = false;
    try {
      await clearPrismaSession();
      if (fs.existsSync(env.whatsappAuthDir)) {
        fs.rmSync(env.whatsappAuthDir, { recursive: true, force: true });
      }
    } catch (err) {
      logger.warn({ err }, 'Não foi possível limpar sessão do WhatsApp');
    }
  }

  private async resolveTargetJid(phone: string, whatsappJid?: string | null): Promise<string> {
    if (!this.sock || this.state !== 'CONNECTED') {
      throw new Error('WhatsApp não está conectado no momento.');
    }

    const digits = phone.replace(/\D/g, '');
    let targetJid =
      whatsappJid && whatsappJid.includes('@')
        ? whatsappJid
        : this.resolvedJidCache.get(digits) || '';

    if (!targetJid) {
      if (digits.length >= 14) {
        targetJid = `${digits}@lid`;
        this.resolvedJidCache.set(digits, targetJid);
      } else {
        targetJid = `${digits}@s.whatsapp.net`;
        try {
          const results = await this.sock.onWhatsApp(targetJid);
          const match = results?.[0];
          if (match && match.exists === false) {
            throw new Error(
              'Este número não possui conta ativa no WhatsApp (pode ser um contato de demonstração).'
            );
          }
          if (match?.exists && match.jid) {
            targetJid = match.jid;
          }
          this.resolvedJidCache.set(digits, targetJid);
        } catch (err) {
          if (err instanceof Error && err.message.includes('não possui conta ativa')) {
            throw err;
          }
        }
      }
    }

    return targetJid;
  }

  public async sendTextMessage(
    phone: string,
    text: string,
    whatsappJid?: string | null
  ): Promise<{ whatsappMessageId: string }> {
    const targetJid = await this.resolveTargetJid(phone, whatsappJid);
    const sent = await this.sock!.sendMessage(targetJid, { text });
    const whatsappMessageId = sent?.key?.id || `local-${Date.now()}`;
    return { whatsappMessageId };
  }

  public async sendMediaMessage(params: {
    phone: string;
    whatsappJid?: string | null;
    tipo: 'AUDIO' | 'IMAGE' | 'DOCUMENT';
    mediaUrl: string;
    mediaMimeType?: string | null;
    mediaFileName?: string | null;
    caption?: string;
  }): Promise<{ whatsappMessageId: string }> {
    const targetJid = await this.resolveTargetJid(params.phone, params.whatsappJid);
    const base64Part = params.mediaUrl.includes(',')
      ? params.mediaUrl.split(',')[1]
      : params.mediaUrl;
    const buffer = Buffer.from(base64Part, 'base64');

    let sent;
    if (params.tipo === 'AUDIO') {
      sent = await this.sock!.sendMessage(targetJid, {
        audio: buffer,
        mimetype: params.mediaMimeType || 'audio/ogg; codecs=opus',
        ptt: true,
      });
    } else if (params.tipo === 'IMAGE') {
      sent = await this.sock!.sendMessage(targetJid, {
        image: buffer,
        caption: params.caption && params.caption !== '[Imagem recebida]' ? params.caption : undefined,
      });
    } else {
      sent = await this.sock!.sendMessage(targetJid, {
        document: buffer,
        mimetype: params.mediaMimeType || 'application/octet-stream',
        fileName: params.mediaFileName || 'documento',
      });
    }

    const whatsappMessageId = sent?.key?.id || `local-${Date.now()}`;
    return { whatsappMessageId };
  }

  public async tryAutoRestoreSession(): Promise<void> {
    if (env.nodeEnv === 'test') return;
    const exists = await hasStoredPrismaSession();
    this.cachedHasSession = exists;
    if (exists || env.whatsappAutoInit) {
      logger.info('Sessão WhatsApp encontrada no banco de dados. Restaurando conexão...');
      await this.connect();
    }
  }
}

export const whatsappService = new BaileysWhatsAppService();
