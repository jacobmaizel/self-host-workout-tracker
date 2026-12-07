import 'server-only';
import { databasePath, openDatabase } from '../scripts/sqlite.mjs';
import { createStore } from './store';

let store: ReturnType<typeof createStore> | undefined;

export function getStore() {
  store ??= createStore(openDatabase(databasePath(), { fileMustExist: true }));
  return store;
}
