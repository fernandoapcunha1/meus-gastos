/**
 * Backup criptografado no celular: mesmo formato do PC (abre com npm run restore e vice-versa).
 * Fica em Documentos/backups do app; o usuario exporta pelo compartilhamento do Android.
 */
import { decryptBackup, encryptBackup } from "@meus-gastos/core";
import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import * as Sharing from "expo-sharing";
import type { SQLiteDatabase } from "expo-sqlite";

const PASS_KEY = "backup_passphrase";
const KEEP = 30;
const SUFFIX = ".db.enc";
export const MIN_PASSPHRASE = 12;

export const getPassphrase = () => SecureStore.getItemAsync(PASS_KEY);
export async function setPassphrase(p: string): Promise<void> {
  if (p.length < MIN_PASSPHRASE) throw new Error(`A senha precisa de ao menos ${MIN_PASSPHRASE} caracteres.`);
  await SecureStore.setItemAsync(PASS_KEY, p);
}

function backupDir(): Directory {
  const dir = new Directory(Paths.document, "backups");
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/** Do mais novo para o mais antigo. */
export function listBackups(): File[] {
  return backupDir()
    .list()
    .filter((f): f is File => f instanceof File && f.name.endsWith(SUFFIX))
    .sort((a, b) => b.name.localeCompare(a.name));
}

/** Data do backup pelo nome do arquivo (meus-gastos-2026-12-09T03-00-00.db.enc). */
export function backupDate(f: File): Date | undefined {
  const m = /(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})/.exec(f.name);
  return m ? new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`) : undefined;
}

export async function createBackup(raw: SQLiteDatabase, passphrase: string): Promise<File> {
  const plain = raw.serializeSync();
  const enc = await encryptBackup(plain, passphrase, (n) => Crypto.getRandomBytes(n));
  const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, "-");
  const file = new File(backupDir(), `meus-gastos-${stamp}${SUFFIX}`);
  file.create({ overwrite: true });
  file.write(enc);
  for (const old of listBackups().slice(KEEP)) old.delete();
  return file;
}

/** Ha backup com menos de `maxAgeMs`? */
export function hasRecentBackup(maxAgeMs: number): boolean {
  const d = listBackups()[0] && backupDate(listBackups()[0]);
  return !!d && Date.now() - d.getTime() < maxAgeMs;
}

export async function shareLatestBackup(): Promise<void> {
  const latest = listBackups()[0];
  if (!latest) throw new Error("Ainda nao ha backup. Toque em \"Fazer backup agora\".");
  await Sharing.shareAsync(latest.uri, { mimeType: "application/octet-stream", dialogTitle: "Exportar backup" });
}

/** Abre o seletor de arquivos; null se o usuario cancelar. */
export async function pickBackupFile(): Promise<Uint8Array | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.[0]) return null;
  return new File(r.assets[0].uri).bytes();
}

export async function downloadBackup(url: string): Promise<Uint8Array> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new Error("Nao consegui baixar os dados do PC. Confira se o Tailscale esta ligado no celular.");
  }
  if (!res.ok) throw new Error(`O PC respondeu ${res.status}. Rode npm run pair de novo.`);
  return new Uint8Array(await res.arrayBuffer());
}

export const decrypt = decryptBackup;
