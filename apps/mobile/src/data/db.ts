/**
 * Banco SQLite do proprio celular (expo-sqlite), com o mesmo schema e as mesmas migrations da API.
 */
import { migrate, type SqlDb, type SqlParams } from "@meus-gastos/core";
import { File } from "expo-file-system";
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

export function openLocalDatabase(): { raw: SQLite.SQLiteDatabase; db: SqlDb } {
  const raw = SQLite.openDatabaseSync(DB_NAME);
  raw.execSync("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  const db = adapt(raw);
  migrate(db);
  return { raw, db };
}

function dbFile(suffix = ""): File {
  const dir = String(SQLite.defaultDatabaseDirectory);
  return new File(dir.startsWith("file://") ? dir : `file://${dir}`, `${DB_NAME}${suffix}`);
}

/** Confere se os bytes sao um banco do Meus Gastos antes de usar (sem tocar no banco atual). */
export function checkDatabaseBytes(bytes: Uint8Array): { transactions: number } {
  // Banco em memoria nao suporta WAL: na copia, marca o cabecalho como journal normal (bytes 18-19).
  const copy = new Uint8Array(bytes);
  if (copy.length > 19 && (copy[18] === 2 || copy[19] === 2)) copy[18] = copy[19] = 1;
  const mem = SQLite.deserializeDatabaseSync(copy);
  try {
    const ok = mem.getFirstSync<{ integrity_check: string }>("PRAGMA integrity_check");
    if (ok?.integrity_check !== "ok") throw new Error("O banco do backup esta corrompido.");
    const n = mem.getFirstSync<{ n: number }>("SELECT COUNT(*) AS n FROM transactions");
    return { transactions: n?.n ?? 0 };
  } catch (e) {
    if (e instanceof Error && e.message.includes("corrompido")) throw e;
    throw new Error("O arquivo nao tem os dados do Meus Gastos.");
  } finally {
    mem.closeSync();
  }
}

/** Troca o banco do celular pelos bytes de um backup. Feche e reabra o banco em volta disto. */
export function replaceDatabaseFile(raw: SQLite.SQLiteDatabase, bytes: Uint8Array): void {
  raw.closeSync();
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = dbFile(suffix);
    if (f.exists) f.delete();
  }
  const target = dbFile();
  target.create({ intermediates: true });
  target.write(bytes);
}
