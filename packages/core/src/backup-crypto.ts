/**
 * Formato do backup criptografado, igual no PC (node:crypto) e no celular (JS puro):
 * "MGBK1" | sal (16) | iv (12) | tag (16) | dados cifrados (AES-256-GCM, chave scrypt N=2^15, r=8, p=1).
 */
import { gcm } from "@noble/ciphers/aes.js";
import { scryptAsync } from "@noble/hashes/scrypt.js";

const MAGIC = new TextEncoder().encode("MGBK1");
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, dkLen: 32 };

function deriveKey(passphrase: string, salt: Uint8Array): Promise<Uint8Array> {
  return scryptAsync(new TextEncoder().encode(passphrase), salt, SCRYPT);
}

/** `random(n)` deve ser um gerador criptografico (no celular, getRandomBytes do expo-crypto). */
export async function encryptBackup(
  plain: Uint8Array,
  passphrase: string,
  random: (n: number) => Uint8Array,
): Promise<Uint8Array> {
  const salt = random(16);
  const iv = random(12);
  const sealed = gcm(await deriveKey(passphrase, salt), iv).encrypt(plain); // dados + tag (16) no fim
  const data = sealed.subarray(0, sealed.length - 16);
  const tag = sealed.subarray(sealed.length - 16);
  const out = new Uint8Array(MAGIC.length + 16 + 12 + 16 + data.length);
  let o = 0;
  for (const part of [MAGIC, salt, iv, tag, data]) {
    out.set(part, o);
    o += part.length;
  }
  return out;
}

export async function decryptBackup(file: Uint8Array, passphrase: string): Promise<Uint8Array> {
  const head = file.subarray(0, MAGIC.length);
  if (head.length !== MAGIC.length || !head.every((b, i) => b === MAGIC[i])) {
    throw new Error("Arquivo nao e um backup do Meus Gastos.");
  }
  let o = MAGIC.length;
  const salt = file.subarray(o, (o += 16));
  const iv = file.subarray(o, (o += 12));
  const tag = file.subarray(o, (o += 16));
  const data = file.subarray(o);
  const sealed = new Uint8Array(data.length + 16);
  sealed.set(data);
  sealed.set(tag, data.length);
  try {
    return gcm(await deriveKey(passphrase, salt), iv).decrypt(sealed);
  } catch {
    throw new Error("Senha errada ou arquivo corrompido.");
  }
}
