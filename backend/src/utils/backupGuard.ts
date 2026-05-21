import fs from 'fs';
import path from 'path';

const DEFAULT_BACKUP_ROOT = '/root/backups/arma-multiclan-platform';
const MAX_BACKUP_AGE_MS = 24 * 60 * 60 * 1000;

export const assertRecentBackup = (options?: { root?: string; now?: Date }) => {
  const root = options?.root || process.env.BACKUP_ROOT || DEFAULT_BACKUP_ROOT;
  const now = options?.now || new Date();

  if (!fs.existsSync(root)) {
    throw new Error(`No existe el directorio de backups: ${root}`);
  }

  const candidates = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const directory = path.join(root, entry.name);
      const databaseDump = path.join(directory, 'database.dump');
      const uploadsArchive = path.join(directory, 'uploads.tar.gz');
      const manifest = path.join(directory, 'manifest.json');

      if (
        !fs.existsSync(databaseDump) ||
        !fs.existsSync(uploadsArchive) ||
        !fs.existsSync(manifest)
      ) {
        return null;
      }

      const stat = fs.statSync(databaseDump);
      return {
        directory,
        mtimeMs: stat.mtimeMs,
      };
    })
    .filter((entry): entry is { directory: string; mtimeMs: number } => Boolean(entry))
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  const latest = candidates[0];
  if (!latest) {
    throw new Error(`No hay backups verificables en ${root}`);
  }

  if (now.getTime() - latest.mtimeMs > MAX_BACKUP_AGE_MS) {
    throw new Error(
      `El backup más reciente es demasiado antiguo: ${latest.directory}. Crea uno nuevo o usa --force-without-backup.`
    );
  }

  return latest.directory;
};
