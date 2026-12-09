/**
 * Analises sobre as transacoes: meta de economia, gastos recorrentes e
 * transferencias entre contas proprias.
 */
import {
  normalizeDescription,
  type RecurringExpense,
  type SavingsMonth,
} from "@meus-gastos/shared";
import type { Db } from "./db/sql";
import { todayBR, type Repository, type StoredTransactionRow } from "./db/repository";

/** "2026-12" -> "2026-11" (ou +n meses). */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/**
 * Primeiro mes em que TODAS as contas bancarias ja tem dados. Antes disso o historico
 * fica incompleto (ex.: a Pluggy so trouxe o Bradesco a partir de um certo mes), e o
 * "guardado" sairia errado (gastos de uma conta sem as entradas da outra).
 */
export function completeHistoryStart(db: Db): string | undefined {
  // Sem nenhuma conta da Pluggy (so lancamentos manuais), o historico comeca no primeiro lancamento.
  const { start } = db
    .prepare(`SELECT MAX(first) AS start FROM (
        SELECT substr(MIN(t.date), 1, 7) AS first FROM transactions t
        JOIN accounts a ON a.id = t.account_id
        WHERE a.kind = 'BANK' AND t.source = 'pluggy' GROUP BY t.account_id)`)
    .get() as { start: string | null };
  if (start) return start;
  const manual = db
    .prepare(`SELECT substr(MIN(t.date), 1, 7) AS first FROM transactions t
      JOIN accounts a ON a.id = t.account_id
      WHERE t.source = 'manual' AND NOT EXISTS (SELECT 1 FROM accounts WHERE source = 'pluggy')`)
    .get() as { first: string | null };
  return manual.first ?? undefined;
}

/**
 * Historico da meta: guardado (entradas - gastos) de cada um dos ultimos `months` meses,
 * do mais antigo ao atual, a partir do primeiro mes com dados completos.
 */
export function savingsHistory(repo: Repository, months = 12, today = todayBR()): SavingsMonth[] {
  const current = today.slice(0, 7);
  const goal = repo.getSavingsGoal();
  const first = completeHistoryStart(repo.db);

  const result: SavingsMonth[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const month = addMonths(current, -i);
    if (!first || month < first) continue;
    const { incomeCents, byGroup, appliedCents, redeemedCents } = repo.monthTotals(month);
    const expensesCents = [...byGroup.values()].filter((c) => c > 0).reduce((s, c) => s + c, 0);
    // Guardar = investir: o salario costuma cair num mes e ser aplicado no seguinte.
    const saved = (appliedCents - redeemedCents) / 100;
    result.push({
      month,
      income: incomeCents / 100,
      expenses: expensesCents / 100,
      applied: appliedCents / 100,
      redeemed: redeemedCents / 100,
      saved,
      goal,
      hit: saved >= goal,
      current: month === current,
    });
  }
  return result;
}

/**
 * Gastos recorrentes: mesma descricao (normalizada) em pelo menos 3 dos ultimos 6 meses,
 * com valor parecido (ate 25% da mediana). Ignora internos, entradas e parcelas de compras.
 */
export function recurringExpenses(repo: Repository, today = todayBR()): RecurringExpense[] {
  const from = `${addMonths(today.slice(0, 7), -5)}-01`;
  const txs = repo
    .resolvedSince(from)
    .filter((t) => !t.internal && t.amount < 0 && !(t.installment && t.installment.total > 1));

  const byKey = new Map<string, typeof txs>();
  for (const t of txs) {
    const key = `${t.accountId}|${normalizeDescription(t.description)}`;
    byKey.set(key, [...(byKey.get(key) ?? []), t]);
  }

  const result: RecurringExpense[] = [];
  for (const [key, list] of byKey) {
    const months = new Set(list.map((t) => t.date.slice(0, 7)));
    if (months.size < 3) continue;
    // Um valor por mes (soma do mes), para assinaturas cobradas uma vez e contas que vem em partes.
    const perMonth = [...months].map((m) =>
      list.filter((t) => t.date.startsWith(m)).reduce((s, t) => s - t.amount, 0),
    );
    const sorted = [...perMonth].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const similar = perMonth.filter((v) => Math.abs(v - median) <= median * 0.25).length;
    if (similar < 3) continue;

    const last = list.at(-1)!;
    result.push({
      // Tudo depois do primeiro "|": a descricao tambem pode ter "|" (e nao pode virar chave repetida).
      key: key.slice(key.indexOf("|") + 1),
      description: last.description,
      group: last.group,
      average: Math.round((perMonth.reduce((s, v) => s + v, 0) / perMonth.length) * 100) / 100,
      lastAmount: -last.amount,
      lastDate: last.date,
      months: months.size,
      accountId: last.accountId,
    });
  }
  return result.sort((a, b) => b.average - a.average);
}

/** Categorias da Pluggy que podem ser uma transferencia entre contas proprias. */
const TRANSFER_CATEGORIES = new Set([
  "Transfers", "Transfer - PIX", "Third party transfer - TED", "Same person transfer", "Transfer - Bank Slip",
]);

/**
 * Detecta transferencias entre suas contas: saida numa conta e entrada de mesmo valor
 * em outra conta sua (Bradesco <-> Nubank) em ate 2 dias. Marca as duas como internas,
 * para nao contarem como gasto nem como receita. Vales e cartoes ficam de fora.
 */
export function detectTransferPairs(db: Db): string[] {
  const rows = db
    .prepare(`SELECT t.* FROM transactions t JOIN accounts a ON a.id = t.account_id
      WHERE a.kind = 'BANK' AND t.source = 'pluggy' ORDER BY t.date`)
    .all() as StoredTransactionRow[];
  const candidates = rows.filter(
    (r) => r.user_internal == null && (r.category == null || TRANSFER_CATEGORIES.has(r.category)),
  );

  const outs = candidates.filter((r) => r.amount_cents < 0);
  const ins = candidates.filter((r) => r.amount_cents > 0);
  const used = new Set<string>();
  const pairs: string[] = [];
  const DAY = 864e5;

  for (const out of outs) {
    const match = ins.find(
      (inc) =>
        !used.has(inc.id) &&
        inc.account_id !== out.account_id &&
        inc.amount_cents === -out.amount_cents &&
        Math.abs(Date.parse(inc.date) - Date.parse(out.date)) <= 2 * DAY,
    );
    if (match) {
      used.add(match.id);
      pairs.push(out.id, match.id);
    }
  }
  return pairs;
}

/**
 * Detecta pagamentos de fatura de cartao feitos pela conta que a Pluggy nao categorizou
 * como "Credit card payment" (ex.: PIX/boleto "PAGTO FATURA" vindo como "Transfers").
 * Os gastos ja contam em cada compra do cartao; o pagamento da fatura contaria em dobro.
 *
 * E pagamento de fatura a saida na conta que:
 * - tem o mesmo valor de uma fatura (ate R$ 1 de diferenca) em ate 10 dias do vencimento
 *   (qualquer categoria: PIX, TED, boleto), ou
 * - e uma transferencia com "FATURA" na descricao (pagamento parcial, fatura antiga).
 */
export function detectBillPayments(db: Db): string[] {
  const rows = db
    .prepare(`SELECT t.* FROM transactions t JOIN accounts a ON a.id = t.account_id
      WHERE a.kind = 'BANK' AND t.source = 'pluggy' AND t.amount_cents < 0 AND t.user_internal IS NULL`)
    .all() as StoredTransactionRow[];
  const bills = db.prepare("SELECT total_cents, due_date FROM bills WHERE total_cents > 0").all() as {
    total_cents: number; due_date: string;
  }[];
  const DAY = 864e5;
  const transferLike = (r: StoredTransactionRow) =>
    r.category == null || TRANSFER_CATEGORIES.has(r.category) || r.category === "Credit card payment";

  return rows
    .filter(
      (r) =>
        (transferLike(r) && BILL_DESCRIPTION.test(r.description)) ||
        bills.some(
          (b) =>
            Math.abs(b.total_cents + r.amount_cents) <= 100 &&
            Math.abs(Date.parse(b.due_date) - Date.parse(r.date)) <= 10 * DAY,
        ),
    )
    .map((r) => r.id);
}

const BILL_DESCRIPTION = /\bFATURA\b/i;

/** Roda as deteccoes automaticas e grava o resultado. Chamado ao fim de cada sync. */
export function refreshTransferPairs(repo: Repository): { pairs: number; billPayments: number } {
  const pairIds = detectTransferPairs(repo.db);
  const paired = new Set(pairIds);
  const billIds = detectBillPayments(repo.db).filter((id) => !paired.has(id));
  repo.setPairedInternal([...pairIds, ...billIds]);
  return { pairs: pairIds.length / 2, billPayments: billIds.length };
}
