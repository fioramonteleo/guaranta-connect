import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export const env = {
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1'),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  databaseUrl: process.env.DATABASE_URL || 'file:./dev.db',
  jwtSecret:
    process.env.JWT_SECRET ||
    'guaranta-connect-dev-secret-key-2026-municipio-guaranta-sp',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  cookieName: process.env.COOKIE_NAME || 'guaranta_connect_session',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  whatsappAuthDir: path.resolve(
    process.cwd(),
    process.env.WHATSAPP_AUTH_DIR || 'auth_info_baileys'
  ),
  whatsappAutoInit: process.env.WHATSAPP_AUTO_INIT === 'true',
  lgpdRetentionDays: Number(process.env.LGPD_RETENTION_DAYS || 365),
  cronTimezone: process.env.CRON_TIMEZONE || 'America/Sao_Paulo',
  aiCronEnabled: process.env.AI_CRON_ENABLED !== 'false',
  aiCronMaxConversations: Number(process.env.AI_CRON_MAX_CONVERSATIONS || 10),
  aiCallTimeoutMs: Number(process.env.AI_CALL_TIMEOUT_MS || 20000),
};
