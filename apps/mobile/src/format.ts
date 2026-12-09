const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** 1234.5 -> "R$ 1.234,50". Com `signed`, mostra "+" em entradas. */
export function money(value: number, { signed = false } = {}): string {
  const text = brl.format(Math.abs(value));
  if (value < 0) return `- ${text}`;
  return signed && value > 0 ? `+ ${text}` : text;
}

const MONTHS = [
  "janeiro", "fevereiro", "marco", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
const WEEKDAYS = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];

export function monthLabel(date: Date): string {
  const name = MONTHS[date.getMonth()];
  return `${name[0].toUpperCase()}${name.slice(1)} ${date.getFullYear()}`;
}

/** "Hoje", "Ontem" ou "segunda, 7 de dezembro". */
export function dayLabel(iso: string, today = new Date()): string {
  const d = new Date(iso);
  const key = (x: Date) => x.toDateString();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (key(d) === key(today)) return "Hoje";
  if (key(d) === key(yesterday)) return "Ontem";
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

/** "08/12" */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Le "12,50" ou "12.50" digitado pelo usuario. Retorna NaN se invalido. */
export function parseMoney(input: string): number {
  const clean = input.replace(/[^\d,.]/g, "");
  // Com virgula, os pontos sao milhar ("1.234,50"); sem virgula, o ponto e decimal ("12.50").
  const normalized = clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : clean;
  return normalized ? Number(normalized) : NaN;
}

/** "15/03/2028" */
export function fullDate(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
}

/** rate 102 + rateType "CDI" -> "102% do CDI"; "PRE" -> "12,5% a.a." */
export function rateLabel(rate?: number, rateType?: string): string | undefined {
  if (rate == null) return undefined;
  const n = rate.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  if (!rateType || rateType === "PRE") return `${n}% a.a.`;
  return `${n}% do ${rateType}`;
}

/** "2027-01" -> "Janeiro 2027" */
export function monthKeyLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return monthLabel(new Date(y, m - 1, 1));
}
