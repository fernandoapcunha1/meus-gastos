import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrations } from "./migrations.js";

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

/**
 * A versao do schema fica em PRAGMA user_version: cada migration roda uma unica vez, em ordem.
 * As chaves estrangeiras ficam desligadas durante as migrations (procedimento recomendado pelo
 * SQLite para recriar tabelas) e sao conferidas antes de cada COMMIT.
 */
function migrate(db: Db): void {
  const { user_version: current } = db.prepare("PRAGMA user_version").get() as {
    user_version: number;
  };
  if (current >= migrations.length) return;

  db.exec("PRAGMA foreign_keys = OFF");
  try {
    for (let version = current + 1; version <= migrations.length; version++) {
      inTransaction(db, () => {
        db.exec(migrations[version - 1]);
        const broken = db.prepare("PRAGMA foreign_key_check").all();
        if (broken.length > 0) {
          throw new Error(`Migration ${version} quebrou ${broken.length} chave(s) estrangeira(s).`);
        }
        db.exec(`PRAGMA user_version = ${version}`);
      });
    }
  } finally {
    db.exec("PRAGMA foreign_keys = ON");
  }
}

export function inTransaction<T>(db: Db, fn: () => T): T {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
