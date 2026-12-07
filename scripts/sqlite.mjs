import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import Database from 'better-sqlite3';

export function databasePath() {
  return resolve(/* turbopackIgnore: true */ process.env.DATABASE_PATH || './data/workouts.sqlite');
}

/** @param {string} path @param {{fileMustExist?: boolean}} [options] */
export function openDatabase(path, options = {}) {
  const db = new Database(path, { timeout: 3000, ...options });
  db.pragma('foreign_keys = ON');
  return db;
}

export function prepareDatabase() {
  const path = databasePath();
  mkdirSync(dirname(path), { recursive: true });
  const db = openDatabase(path);
  db.pragma('journal_mode = WAL');
  return db;
}
