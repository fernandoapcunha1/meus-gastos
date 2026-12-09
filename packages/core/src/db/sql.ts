import { migrations } from "./migrations";

/**
 * O minimo de SQLite que o nucleo usa. O DatabaseSync do node:sqlite ja tem esse formato;
 * no celular, um adaptador sobre o expo-sqlite implementa o mesmo.
 * Parametros nomeados sem prefixo ({ id: 1 } para ":id").
 */
export type SqlParams = Record<string, unknown> | unknown[];
export interface SqlStatement {
  run(params?: SqlParams): { changes: number | bigint };
  get(params?: SqlParams): unknown;
  all(params?: SqlParams): unknown[];
}
export interface SqlDb {
  exec(sql: string): void;
  prepare(sql: string): SqlStatement;
}

/** Nome antigo, usado em todo o codigo. */
export type Db = SqlDb;

/**
 * A versao do schema fica em PRAGMA user_version: cada migration roda uma unica vez, em ordem.
 * As chaves estrangeiras ficam desligadas durante as migrations (procedimento recomendado pelo
 * SQLite para recriar tabelas) e sao conferidas antes de cada COMMIT.
 */
export function migrate(db: Db): void {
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
