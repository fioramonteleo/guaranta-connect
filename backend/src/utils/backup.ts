import fs from 'fs';
import path from 'path';

export function createDatabaseBackup(): { filename: string; fullPath: string; sizeBytes: number } {
  const dbPath = path.resolve(process.cwd(), 'prisma', 'dev.db');
  if (!fs.existsSync(dbPath)) {
    throw new Error('Arquivo do banco SQLite (prisma/dev.db) não encontrado.');
  }

  const backupDir = path.resolve(process.cwd(), 'backups');
  fs.mkdirSync(backupDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `guaranta-connect-backup-${stamp}.db`;
  const fullPath = path.join(backupDir, filename);

  fs.copyFileSync(dbPath, fullPath);
  const stats = fs.statSync(fullPath);

  return {
    filename,
    fullPath,
    sizeBytes: stats.size,
  };
}

if (require.main === module) {
  try {
    const result = createDatabaseBackup();
    console.log(`Backup criado com sucesso: ${result.fullPath} (${result.sizeBytes} bytes)`);
  } catch (err) {
    console.error('Erro ao criar backup:', err);
    process.exit(1);
  }
}
