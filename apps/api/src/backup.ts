/**
 * Backup criptografado do banco SQLite.
 *
 * Formato do arquivo .db.enc: "MGBK1" | sal (16) | iv (12) | tag (16) | dados cifrados.
 * Cifra: AES-256-GCM; chave derivada da BACKUP_PASSPHRASE com scrypt. Sem a senha,
 * o arquivo e inutil (e qualquer alteracao nele e detectada ao restaurar).
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { backup, type DatabaseSync } from "node:sqlite";

const MAGIC = Buffer.from("MGBK1");
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const BACKUP_SUFFIX = ".db.enc";

function key(passphrase: string, salt: Buffer): Buffer {
  return scryptSync(passphrase, salt, 32, SCRYPT);
}

export function encrypt(plain: Buffer, passphrase: string): Buffer {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(passphrase, salt), iv);
  const data = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), data]);
}

export function decrypt(file: Buffer, passphrase: string): Buffer {
  if (!file.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("Arquivo nao e um backup do Meus Gastos.");
  let o = MAGIC.length;
  const salt = file.subarray(o, (o += 16));
  const iv = file.subarray(o, (o += 12));
  const tag = file.subarray(o, (o += 16));
  const decipher = createDecipheriv("aes-256-gcm", key(passphrase, salt), iv);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(file.subarray(o)), decipher.final()]);
  } catch {
    throw new Error("Senha errada ou arquivo corrompido.");
  }
}

/** "2026-12-09T03-00-00" (sem ":" para funcionar como nome de arquivo no Windows). */
function stamp(now: Date): string {
  return now.toISOString().slice(0, 19).replace(/:/g, "-");
}

export type BackupOptions = { dir: string; passphrase: string; keep: number; now?: Date };

/**
 * Copia o banco com a API de backup do SQLite (consistente mesmo com a API gravando),
 * cifra, grava em `dir` e apaga os mais antigos alem de `keep`. Retorna o caminho criado.
 */
export async function createBackup(db: DatabaseSync, opts: BackupOptions): Promise<string> {
  mkdirSync(opts.dir, { recursive: true });
  const name = `meus-gastos-${stamp(opts.now ?? new Date())}`;
  const tmp = join(opts.dir, `${name}.tmp`);
  const out = join(opts.dir, `${name}${BACKUP_SUFFIX}`);
  try {
    await backup(db, tmp);
    writeFileSync(out, encrypt(readFileSync(tmp), opts.passphrase), { mode: 0o600 });
  } finally {
    rmSync(tmp, { force: true });
  }
  pruneBackups(opts.dir, opts.keep);
  return out;
}

/** Backups do mais novo para o mais antigo. */
export function listBackups(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((f) => f.endsWith(BACKUP_SUFFIX))
      .sort()
      .reverse()
      .map((f) => join(dir, f));
  } catch {
    return [];
  }
}

export function pruneBackups(dir: string, keep: number): void {
  for (const file of listBackups(dir).slice(Math.max(keep, 1))) rmSync(file, { force: true });
}

/** Ha backup mais novo que `maxAgeMs`? */
export function hasRecentBackup(dir: string, maxAgeMs: number, now = Date.now()): boolean {
  const latest = listBackups(dir)[0];
  return !!latest && now - statSync(latest).mtimeMs < maxAgeMs;
}
