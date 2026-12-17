import pino from 'pino';
import { env } from './env';

export const logger = pino({
  level: env.nodeEnv === 'test' ? 'silent' : env.isProd ? 'info' : 'debug',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.senha',
      '*.senha_hash',
      '*.token',
      '*.apiKey',
      '*.GEMINI_API_KEY',
      '*.cpf',
    ],
    censor: '[REDACTED]',
  },
});
