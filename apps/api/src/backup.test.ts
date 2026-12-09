import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { decryptBackup, encryptBackup } from "@meus-gastos/core";
import { createBackup, decrypt, encrypt, hasRecentBackup, listBackups } from "./backup.js";

const PASS = "senha-de-teste-longa";
const dirs: string[] = [];
const tempDir = () => {
  const d = mkdtempSync(join(tmpdir(), "mg-backup-"));
  dirs.push(d);
  return d;
};
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

describe("criptografia do backup", () => {
  it("cifra e decifra; nao contem o texto original", () => {
    const plain = Buffer.from("SQLite format 3 ... MERCADO 123,45");
    const enc = encrypt(plain, PASS);
    expect(enc.includes(Buffer.from("MERCADO"))).toBe(false);
    expect(decrypt(enc, PASS).equals(plain)).toBe(true);
  });

  it("rejeita senha errada e arquivo adulterado", () => {
    const enc = encrypt(Buffer.from("dados"), PASS);
    expect(() => decrypt(enc, "outra-senha-qualquer")).toThrow(/Senha errada/);
    const tampered = Buffer.from(enc);
    tampered[tampered.length - 1] ^= 1;
    expect(() => decrypt(tampered, PASS)).toThrow(/Senha errada/);
    expect(() => decrypt(Buffer.from("nao e backup"), PASS)).toThrow(/nao e um backup/);
  });
});

describe("createBackup", () => {
  it("gera um banco valido ao restaurar e mantem so os mais recentes", async () => {
    const dir = tempDir();
    const db = new DatabaseSync(join(dir, "origem.db"));
    db.exec("CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('a'), ('b');");

    for (let i = 0; i < 4; i++) {
      await createBackup(db, { dir, passphrase: PASS, keep: 3, now: new Date(Date.UTC(2026, 11, 1 + i)) });
    }
    const files = listBackups(dir);
    expect(files).toHaveLength(3);
    expect(files[0]).toMatch(/meus-gastos-2026-12-04T00-00-00\.db\.enc$/);
    expect(hasRecentBackup(dir, 60_000)).toBe(true);

    const restored = join(dir, "restaurado.db");
    writeFileSync(restored, decrypt(readFileSync(files[0]), PASS));
    const copy = new DatabaseSync(restored, { readOnly: true });
    expect(copy.prepare("SELECT COUNT(*) AS n FROM t").get()).toEqual({ n: 2 });
    copy.close();
    db.close();
  });

  it("sem backups, nao ha backup recente", () => {
    expect(hasRecentBackup(tempDir(), 60_000)).toBe(false);
  });
});

describe("compatibilidade PC <-> celular", () => {
  it("backup do PC abre com o codigo do celular e vice-versa", async () => {
    const plain = Buffer.from("SQLite format 3 dados de teste");
    const doPc = encrypt(plain, PASS);
    expect(Buffer.from(await decryptBackup(doPc, PASS)).equals(plain)).toBe(true);

    const doCelular = await encryptBackup(plain, PASS, (n) => randomBytes(n));
    expect(decrypt(Buffer.from(doCelular), PASS).equals(plain)).toBe(true);
    await expect(decryptBackup(doCelular, "senha-errada-qualquer")).rejects.toThrow(/Senha errada/);
  });
});
