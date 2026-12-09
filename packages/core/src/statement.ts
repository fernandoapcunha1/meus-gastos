/**
 * Leitura de extratos bancarios (OFX e CSV) para importar numa conta manual.
 * TypeScript puro: roda igual no celular e nos testes.
 *
 * Saida padronizada: data yyyy-mm-dd, valor em reais com sinal (negativo = saiu dinheiro)
 * e descricao. O OFX ainda traz um id por lancamento (FITID), usado para nao duplicar.
 */

export type StatementLine = {
  /** yyyy-mm-dd */
  date: string;
  /** Reais; negativo = dinheiro saindo. */
  amount: number;
  description: string;
  /** Id do lancamento no banco (OFX). */
  fitId?: string;
};

export type ParsedStatement = {
  format: "ofx" | "csv";
  lines: StatementLine[];
  /**
   * O arquivo parece ter o sinal invertido (ex.: CSV da fatura do Nubank, em que compra e positiva).
   * O app sugere inverter, mas a pessoa decide.
   */
  suggestInvert: boolean;
};

export class StatementError extends Error {}

/* ---------------- Texto do arquivo ---------------- */

/** Bytes do arquivo -> texto. UTF-8 quando valido; senao Windows-1252 (comum em OFX de banco). */
export function decodeStatement(bytes: Uint8Array): string {
  let start = 0;
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) start = 3; // BOM
  const utf8 = decodeUtf8(bytes, start);
  return utf8 ?? decodeLatin1(bytes, start);
}

function decodeUtf8(b: Uint8Array, start: number): string | undefined {
  let out = "";
  for (let i = start; i < b.length; ) {
    const c = b[i];
    let cp: number;
    let n: number;
    if (c < 0x80) [cp, n] = [c, 0];
    else if (c >= 0xc2 && c < 0xe0) [cp, n] = [c & 0x1f, 1];
    else if (c >= 0xe0 && c < 0xf0) [cp, n] = [c & 0x0f, 2];
    else if (c >= 0xf0 && c < 0xf5) [cp, n] = [c & 0x07, 3];
    else return undefined;
    // Byte de continuacao faltando (fim do arquivo) ou invalido: nao e UTF-8.
    for (let k = 1; k <= n; k++) {
      const cc = b[i + k];
      if (cc === undefined || (cc & 0xc0) !== 0x80) return undefined;
      cp = (cp << 6) | (cc & 0x3f);
    }
    out += String.fromCodePoint(cp);
    i += n + 1;
  }
  return out;
}

/** Windows-1252 nos 0x80-0x9f (aspas, travessao, euro); o resto e igual ao Latin-1. */
const CP1252: Record<number, string> = {
  0x80: "€", 0x82: "‚", 0x84: "„", 0x85: "…", 0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”",
  0x95: "•", 0x96: "–", 0x97: "—", 0x99: "™",
};

function decodeLatin1(b: Uint8Array, start: number): string {
  let out = "";
  for (let i = start; i < b.length; i++) out += CP1252[b[i]] ?? String.fromCharCode(b[i]);
  return out;
}

/* ---------------- Formato ---------------- */

/** Le um extrato OFX ou CSV (o formato e detectado pelo conteudo). */
export function parseStatement(text: string): ParsedStatement {
  const parsed = /<OFX>|OFXHEADER/i.test(text) ? parseOfx(text) : parseCsv(text);
  if (parsed.lines.length === 0) throw new StatementError("Nao encontrei lancamentos nesse arquivo.");
  return parsed;
}

/* ---------------- OFX ---------------- */

export function parseOfx(text: string): ParsedStatement {
  const lines: StatementLine[] = [];
  // OFX 1.x e SGML: as tags de valor podem nao ter fechamento. Cada bloco vai ate o proximo.
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  for (const raw of blocks) {
    const block = raw.split(/<\/STMTTRN>/i)[0];
    const tag = (name: string) => {
      const m = new RegExp(`<${name}>([^<\\r\\n]*)`, "i").exec(block);
      return m ? decodeEntities(m[1].trim()) : undefined;
    };
    const posted = tag("DTPOSTED");
    const amount = parseAmount(tag("TRNAMT") ?? "");
    if (!posted || !/^\d{8}/.test(posted) || !Number.isFinite(amount)) continue;
    const memo = tag("MEMO");
    const name = tag("NAME");
    const description = [name, memo].filter((s, i, all) => s && all.indexOf(s) === i).join(" - ") || "Sem descricao";
    lines.push({
      date: `${posted.slice(0, 4)}-${posted.slice(4, 6)}-${posted.slice(6, 8)}`,
      amount,
      description: description.replace(/\s+/g, " "),
      fitId: tag("FITID") || undefined,
    });
  }
  return { format: "ofx", lines, suggestInvert: false };
}

function decodeEntities(s: string): string {
  return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

/* ---------------- CSV ---------------- */

const DATE_COL = /^(data|date|dt)\b|data (do |de )?(lan[cç]amento|movimento|compra|transa[cç][aã]o)/i;
const AMOUNT_COL = /^(valor|amount|quantia|montante|valor \(r\$\)|valor r\$)/i;
const DESC_COL = /descri|title|t[ií]tulo|hist[oó]rico|lan[cç]amento|estabelecimento|memo|detalhe/i;
const CREDIT_COL = /^(entrada|cr[eé]dito|credit)/i;
const DEBIT_COL = /^(sa[ií]da|d[eé]bito|debit)/i;

export function parseCsv(text: string): ParsedStatement {
  const rows = splitRows(text);
  if (rows.length === 0) throw new StatementError("Arquivo vazio.");

  // Cabecalho: a primeira linha (entre as 15 primeiras) com coluna de data e de valor.
  let headerIdx = -1;
  let cols: { date: number; amount: number; desc: number; credit: number; debit: number } | undefined;
  for (let i = 0; i < Math.min(rows.length, 15) && !cols; i++) {
    const names = rows[i].map((c) => c.trim().toLowerCase());
    const find = (re: RegExp, exclude: number[] = []) => names.findIndex((n, idx) => re.test(n) && !exclude.includes(idx));
    const date = find(DATE_COL);
    if (date < 0) continue;
    const amount = find(AMOUNT_COL, [date]);
    const credit = find(CREDIT_COL, [date]);
    const debit = find(DEBIT_COL, [date]);
    if (amount < 0 && (credit < 0 || debit < 0)) continue;
    const desc = find(DESC_COL, [date, amount, credit, debit]);
    cols = { date, amount, desc, credit, debit };
    headerIdx = i;
  }
  if (!cols) {
    throw new StatementError("Nao reconheci as colunas do CSV. Ele precisa ter colunas de data e de valor.");
  }

  const header = rows[headerIdx].map((c) => c.trim().toLowerCase());
  // Fatura do cartao do Nubank (date,title,amount): compra vem positiva.
  const suggestInvert = header.includes("title") && header.includes("amount");

  const lines: StatementLine[] = [];
  for (const row of rows.slice(headerIdx + 1)) {
    const date = parseDate(row[cols.date] ?? "");
    let amount: number;
    if (cols.amount >= 0) {
      amount = parseAmount(row[cols.amount] ?? "");
    } else {
      const credit = parseAmount(row[cols.credit] ?? "");
      const debit = parseAmount(row[cols.debit] ?? "");
      amount = (Number.isFinite(credit) ? Math.abs(credit) : 0) - (Number.isFinite(debit) ? Math.abs(debit) : 0);
    }
    if (!date || !Number.isFinite(amount) || amount === 0) continue;
    const description = (cols.desc >= 0 ? row[cols.desc] : "")?.trim().replace(/\s+/g, " ") || "Sem descricao";
    lines.push({ date, amount, description });
  }
  return { format: "csv", lines, suggestInvert };
}

/** Separa linhas e colunas, com aspas ("a;b" e "" dentro de aspas). Detecta ; , ou tab. */
function splitRows(text: string): string[][] {
  const clean = text.replace(/\r\n?/g, "\n");
  const sample = clean.split("\n").slice(0, 15).join("\n");
  const count = (ch: string) => sample.split(ch).length - 1;
  const delim = [";", "\t", ","].reduce((best, d) => (count(d) > count(best) ? d : best), ";");

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

/** "25/12/2026", "25/12/26", "2026-12-25", "25-12-2026", "2026-12-25T10:00:00" -> "2026-12-25". */
export function parseDate(raw: string): string | undefined {
  const s = raw.trim();
  let y: number, m: number, d: number;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else {
    match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/.exec(s);
    if (!match) return undefined;
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (y < 100) y += 2000;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return undefined;
  return dt.toISOString().slice(0, 10);
}

/**
 * Valor em texto -> numero. Aceita "R$ 1.234,56", "-1234.56", "1,234.56", "(12,00)", "12,00-", "12,00 D".
 * NaN se nao for um valor.
 */
export function parseAmount(raw: string): number {
  let s = raw.trim().replace(/R\$|\s/gi, "");
  if (!s) return NaN;
  let negative = false;
  if (/^\(.*\)$/.test(s)) [negative, s] = [true, s.slice(1, -1)];
  if (/[-−]$/.test(s)) [negative, s] = [true, s.slice(0, -1)];
  if (/D$/i.test(s)) [negative, s] = [true, s.slice(0, -1)];
  else if (/C$/i.test(s)) s = s.slice(0, -1);
  if (/^[-−]/.test(s)) [negative, s] = [!negative, s.slice(1)];
  if (s.startsWith("+")) s = s.slice(1);
  if (!/^[\d.,]+$/.test(s)) return NaN;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let normalized: string;
  if (lastComma >= 0 && lastDot >= 0) {
    // O ultimo separador e o decimal; o outro e milhar.
    normalized = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    normalized = /^\d{1,3}(,\d{3})+$/.test(s) && s.split(",").length > 2 ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (lastDot >= 0) {
    // "1.234.567" (so milhar) vs "12.50" (decimal).
    normalized = s.split(".").length > 2 ? s.replace(/\./g, "") : s;
  } else normalized = s;
  const n = Number(normalized);
  if (!Number.isFinite(n)) return NaN;
  return Math.round((negative ? -n : n) * 100) / 100;
}

/* ---------------- Id estavel (nao duplicar ao importar de novo) ---------------- */

/** Hash FNV-1a de 64 bits (dois de 32) em hex: estavel e sem depender de crypto. */
export function stableHash(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}

/**
 * Id de cada linha importada. Com FITID usa ele; sem, usa data+valor+descricao e a ordem
 * entre linhas iguais (dois cafes iguais no mesmo dia viram dois lancamentos).
 */
export function statementIds(accountId: string, lines: StatementLine[]): string[] {
  const seen = new Map<string, number>();
  return lines.map((l) => {
    const base = l.fitId ? `f|${l.fitId}` : `h|${l.date}|${Math.round(l.amount * 100)}|${l.description.toUpperCase()}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return `import-${stableHash(`${accountId}|${base}|${l.fitId ? 1 : n}`)}`;
  });
}
