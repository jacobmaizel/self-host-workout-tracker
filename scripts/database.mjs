import { constants, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import Database from 'better-sqlite3';
import { databasePath, openDatabase, prepareDatabase } from './sqlite.mjs';

async function main() {
  const [, , command, filename] = process.argv;
  if (command === 'migrate') {
    const unit = process.env.WORKOUT_UNIT || 'lb';
    if (!['lb', 'kg'].includes(unit)) throw new Error('WORKOUT_UNIT must be lb or kg');
    new Intl.DateTimeFormat('en', { timeZone: process.env.TZ || 'America/New_York' });
    const db = prepareDatabase();
    try {
      migrate(drizzle(db), { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) });
      db.prepare('INSERT INTO settings (id, unit) VALUES (1, ?) ON CONFLICT (id) DO NOTHING').run(unit);
    } finally {
      db.close();
    }
    return;
  }
  if (!filename || !['backup', 'restore'].includes(command)) {
    throw new Error('Usage: node scripts/database.mjs migrate|backup FILE|restore FILE');
  }
  const file = resolve(filename);
  const live = databasePath();
  if (command === 'backup') {
    const db = openDatabase(live, { fileMustExist: true });
    try {
      mkdirSync(dirname(file), { recursive: true });
      if (existsSync(file)) throw new Error('Backup destination already exists');
      const temporary = mkdtempSync(join(dirname(file), '.workout-backup-'));
      try {
        const snapshot = join(temporary, 'workouts.sqlite');
        await db.backup(snapshot);
        linkSync(snapshot, file);
      } finally {
        rmSync(temporary, { recursive: true, force: true });
      }
      console.log(`Saved SQLite backup to ${file}`);
    } finally {
      db.close();
    }
    return;
  }
  if ([live, `${live}-wal`, `${live}-shm`].some((path) => existsSync(path))) {
    throw new Error('Restore requires a fresh database volume');
  }
  const backup = new Database(file, { readonly: true, fileMustExist: true });
  try {
    if (backup.pragma('quick_check', { simple: true }) !== 'ok') throw new Error('Backup integrity check failed');
    if (!backup.prepare('SELECT unit FROM settings WHERE id = 1').get()) throw new Error('Backup has no workout settings');
  } finally {
    backup.close();
  }
  mkdirSync(dirname(live), { recursive: true });
  copyFileSync(file, live, constants.COPYFILE_EXCL);
  console.log(`Restored SQLite backup to ${live}`);
}

main().catch((error) => {
  console.error(`Database: ${error.message}`);
  process.exitCode = 1;
});
