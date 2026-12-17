import fs from 'fs';
import path from 'path';
import { prisma } from '../database/prisma';

export async function createDatabaseBackup(): Promise<{
  filename: string;
  fullPath: string;
  sizeBytes: number;
}> {
  const backupDir = path.resolve(process.cwd(), 'backups');
  fs.mkdirSync(backupDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dbPath = path.resolve(process.cwd(), 'prisma', 'dev.db');

  // Se for SQLite local, copia o arquivo .db diretamente
  if ((process.env.DATABASE_URL || '').startsWith('file:') && fs.existsSync(dbPath)) {
    const filename = `guaranta-connect-backup-${stamp}.db`;
    const fullPath = path.join(backupDir, filename);
    fs.copyFileSync(dbPath, fullPath);
    const stats = fs.statSync(fullPath);
    return { filename, fullPath, sizeBytes: stats.size };
  }

  // Para PostgreSQL (Neon), exporta snapshot JSON completo das tabelas
  const [users, categories, contacts, conversations, messages, quickReplies] =
    await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
          nome: true,
          username: true,
          email: true,
          perfil: true,
          ativo: true,
          createdAt: true,
        },
      }),
      prisma.category.findMany(),
      prisma.contact.findMany(),
      prisma.conversation.findMany(),
      prisma.message.findMany(),
      prisma.quickReply.findMany(),
    ]);

  const filename = `guaranta-connect-backup-${stamp}.json`;
  const fullPath = path.join(backupDir, filename);
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      users,
      categories,
      contacts,
      conversations,
      messages,
      quickReplies,
    },
    null,
    2
  );
  fs.writeFileSync(fullPath, payload, 'utf-8');
  const stats = fs.statSync(fullPath);

  return { filename, fullPath, sizeBytes: stats.size };
}

if (require.main === module) {
  createDatabaseBackup()
    .then((result) => {
      console.log(`Backup criado com sucesso: ${result.fullPath} (${result.sizeBytes} bytes)`);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Erro ao criar backup:', err);
      process.exit(1);
    });
}
