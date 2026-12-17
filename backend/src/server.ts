import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './database/prisma';
import { socketManager } from './sockets/socketManager';
import { whatsappService } from './whatsapp/baileysService';
import { handleIncomingWhatsAppMessage } from './services/messageService';
import {
  startAiClassificationCron,
  stopAiClassificationCron,
} from './jobs/aiClassificationJob';

async function bootstrap() {
  await prisma.$connect();

  const app = createApp();
  const server = http.createServer(app);

  socketManager.init(server);

  whatsappService.onIncomingMessage(async (incoming) => {
    await handleIncomingWhatsAppMessage(incoming);
  });

  server.listen(env.port, env.host, () => {
    logger.info(
      { host: env.host, port: env.port, env: env.nodeEnv },
      `Guarantã Connect Backend iniciado em http://${env.host}:${env.port}`
    );
    startAiClassificationCron();
    void whatsappService.tryAutoRestoreSession();
  });

  const shutdown = async () => {
    logger.info('Encerrando servidor Guarantã Connect...');
    stopAiClassificationCron();
    await whatsappService.disconnect(false);
    await prisma.$disconnect();
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Falha crítica ao iniciar o backend');
  process.exit(1);
});
