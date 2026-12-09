/**
 * Banco SQLite do proprio celular (expo-sqlite), com o mesmo schema e as mesmas migrations da API.
 */
import { migrate, type SqlDb, type SqlParams } from "@meus-gastos/core";
import * as SQLite from "expo-sqlite";

export const DB_NAME = "meus-gastos.db";

type Bind = SQLite.SQLiteBindValue;

function value(v: unknown): Bind {
  if (v === undefined) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  return v as Bind;
}

/** O nucleo usa parametros sem prefixo ({ id }); o expo-sqlite quer a chave com ":" ({ ":id" }). */
function bind(params?: SqlParams): SQLite.SQLiteBindParams {
  if (params === undefined) return [];
  if (Array.isArray(params)) return params.map(value);
  const out: Record<string, Bind> = {};
  for (const [k, v] of Object.entries(params)) out[/^[:@$]/.test(k) ? k : `:${k}`] = value(v);
  return out;
}

/** Adapta o expo-sqlite ao formato SqlDb do nucleo (cada chamada prepara e finaliza o statement). */
export function adapt(db: SQLite.SQLiteDatabase): SqlDb {
  return {
    exec: (sql) => db.execSync(sql),
    prepare: (sql) => ({
      run: (p) => ({ changes: db.runSync(sql, bind(p)).changes }),
      get: (p) => db.getFirstSync(sql, bind(p)) ?? undefined,
      all: (p) => db.getAllSync(sql, bind(p)),
    }),
  };
}

function openAndMigrate(): { raw: SQLite.SQLiteDatabase; db: SqlDb } {
  const raw = SQLite.openDatabaseSync(DB_NAME);
  raw.execSync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  const db = adapt(raw);
  migrate(db);
  return { raw, db };
}

/**
 * Abre o banco do celular. Se ele estiver ilegivel (ex.: interrompido no meio de uma troca),
 * recria vazio para o app abrir; os dados voltam pela importacao/backup ou pela Pluggy.
 */
export function openLocalDatabase(): { raw: SQLite.SQLiteDatabase; db: SqlDb; recreated: boolean } {
  try {
    return { ...openAndMigrate(), recreated: false };
  } catch (error) {
    console.error("Banco local ilegivel, recriando:", error);
    try {
      SQLite.deleteDatabaseSync(DB_NAME);
    } catch {
      // ja nao existe ou esta inacessivel; tenta abrir mesmo assim
    }
    return { ...openAndMigrate(), recreated: true };
  }
}

/** Abre os bytes de um backup em memoria (sem tocar no banco do app). */
function openInMemory(bytes: Uint8Array): SQLite.SQLiteDatabase {
  // Banco em memoria nao suporta WAL: na copia, marca o cabecalho como journal normal (bytes 18-19).
  const copy = new Uint8Array(bytes);
  if (copy.length > 19 && (copy[18] === 2 || copy[19] === 2)) copy[18] = copy[19] = 1;
  return SQLite.deserializeDatabaseSync(copy);
}

/**
 * Troca o conteudo do banco do app pelo de um backup, sem fechar nem apagar arquivos:
 * confere o backup em memoria e copia com a API de backup do SQLite (tudo ou nada).
 */
export function restoreFromBytes(raw: SQLite.SQLiteDatabase, bytes: Uint8Array): { transactions: number } {
  let mem: SQLite.SQLiteDatabase;
  try {
    mem = openInMemory(bytes);
  } catch {
    throw new Error("O arquivo nao e um banco do app Minhas Finanças.");
  }
  try {
    const ok = mem.getFirstSync<{ integrity_check: string }>("PRAGMA integrity_check");
    if (ok?.integrity_check !== "ok") throw new Error("O banco do backup esta corrompido.");
    let transactions = 0;
    try {
      transactions = mem.getFirstSync<{ n: number }>("SELECT COUNT(*) AS n FROM transactions")?.n ?? 0;
    } catch {
      throw new Error("O arquivo nao tem os dados do app Minhas Finanças.");
    }
    SQLite.backupDatabaseSync({ sourceDatabase: mem, destDatabase: raw });
    raw.execSync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    migrate(adapt(raw));
    return { transactions };
  } finally {
    mem.closeSync();
  }
}
