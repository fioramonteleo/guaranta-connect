import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { verifyToken } from '../middlewares/auth';
import { AuthUserPayload } from '../types';

interface AuthenticatedSocket extends Socket {
  user?: AuthUserPayload;
}

class SocketManager {
  private io: Server | null = null;

  public init(httpServer: HttpServer): Server {
    this.io = new Server(httpServer, {
      cors: {
        origin: env.corsOrigins,
        credentials: true,
      },
    });

    this.io.use((socket: AuthenticatedSocket, next) => {
      try {
        let token = socket.handshake.auth?.token as string | undefined;

        if (!token && socket.handshake.headers.cookie) {
          const cookies = socket.handshake.headers.cookie.split(';').reduce<Record<string, string>>(
            (acc, part) => {
              const [k, ...v] = part.trim().split('=');
              if (k) acc[k] = decodeURIComponent(v.join('='));
              return acc;
            },
            {}
          );
          token = cookies[env.cookieName];
        }

        if (!token) {
          return next(new Error('Autenticação obrigatória para conexão em tempo real.'));
        }

        const payload = verifyToken(token);
        socket.user = payload;
        next();
      } catch {
        next(new Error('Sessão inválida para Socket.IO.'));
      }
    });

    this.io.on('connection', (socket: AuthenticatedSocket) => {
      logger.info({ userId: socket.user?.id, socketId: socket.id }, 'Cliente Socket.IO conectado');
      socket.join('global');
      if (socket.user?.perfil === 'ADMIN') {
        socket.join('admins');
      }

      socket.on('conversation:join', (conversationId: string) => {
        if (typeof conversationId === 'string' && conversationId.trim()) {
          socket.join(`conversation:${conversationId}`);
        }
      });

      socket.on('conversation:leave', (conversationId: string) => {
        if (typeof conversationId === 'string' && conversationId.trim()) {
          socket.leave(`conversation:${conversationId}`);
        }
      });

      socket.on('disconnect', () => {
        logger.debug({ socketId: socket.id }, 'Cliente Socket.IO desconectado');
      });
    });

    return this.io;
  }

  public emit(event: string, payload: unknown): void {
    if (!this.io) return;
    this.io.to('global').emit(event, payload);
  }

  public emitToAdmins(event: string, payload: unknown): void {
    if (!this.io) return;
    this.io.to('admins').emit(event, payload);
  }

  public emitToConversation(conversationId: string, event: string, payload: unknown): void {
    if (!this.io) return;
    this.io.to(`conversation:${conversationId}`).emit(event, payload);
  }

  public getIO(): Server | null {
    return this.io;
  }
}

export const socketManager = new SocketManager();
