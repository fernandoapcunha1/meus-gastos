import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "@meus-gastos/core";

export { inTransaction } from "@meus-gastos/core";
export type Db = DatabaseSync;

/**
 * Abre (ou cria) o banco SQLite e aplica as migrations pendentes.
 * Use ":memory:" nos testes.
 */
export function openDatabase(path: string): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  migrate(db);
  return db;
}
