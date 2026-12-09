import type { SyncResult } from "@meus-gastos/shared";
import { inTransaction } from "./db/database.js";
import type { Repository } from "./db/repository.js";
import { refreshTransferPairs } from "./insights.js";
import type { PluggyClient } from "./pluggy/client.js";
import {
  detectInstitution, toAccountRow, toBillRow, toInvestmentRow, toItemRow, toTransactionRow,
} from "./pluggy/mappers.js";

/**
 * Quantos dias antes da ultima sincronizacao buscamos de novo.
 * Cobre lancamentos que mudam depois de aparecer (pendente -> efetivado,
 * compras de cartao que chegam atrasadas, estornos, lancamento que entra numa fatura fechada).
 */
export const OVERLAP_DAYS = 45;
const DAY_MS = 24 * 60 * 60 * 1000;

export type SyncDeps = {
  pluggy: Pick<
    PluggyClient,
    "getItem" | "listAccounts" | "listTransactions" | "listInvestments" | "listBills"
  >;
  repo: Repository;
  itemIds: string[];
  now?: () => Date;
};

/**
 * Sincroniza itens, contas, investimentos e transacoes da Pluggy para o banco local.
 * - Primeira vez de cada conta: busca todo o historico disponivel.
 * - Depois: so a janela desde (ultima sync - OVERLAP_DAYS).
 * - Gravacao por id (upsert): repetir a sync nunca duplica.
 * - Pendentes que sumiram da janela sao removidos (a Pluggy pode trocar o id ao efetivar).
 * Cada conta e gravada numa transacao do banco: ou entra inteira, ou nada.
 */
export async function syncAll({ pluggy, repo, itemIds, now = () => new Date() }: SyncDeps) {
  const startedAt = now().toISOString();
  const result: SyncResult = {
    accounts: 0, investments: 0, upserted: 0, removed: 0, startedAt, finishedAt: "",
  };

  for (const itemId of itemIds) {
    const item = await pluggy.getItem(itemId);
    const accounts = await pluggy.listAccounts(itemId);
    const investments = await pluggy.listInvestments(itemId);

    inTransaction(repo.db, () => {
      repo.upsertItem(toItemRow(item, startedAt, detectInstitution(accounts)));
      for (const account of accounts) repo.upsertAccount(toAccountRow(account, startedAt));
      // Investimentos sao poucos: guardamos sempre o retrato completo e atual.
      repo.replaceInvestments(itemId, investments.map((i) => toInvestmentRow(i, startedAt)));
    });
    result.investments += investments.length;

    for (const account of accounts) {
      const lastSync = repo.getLastSync(account.id);
      const from = lastSync
        ? new Date(Date.parse(lastSync) - OVERLAP_DAYS * DAY_MS).toISOString().slice(0, 10)
        : undefined;

      const txs = await pluggy.listTransactions(account.id, { from });
      const bills = account.type === "CREDIT" ? await pluggy.listBills(account.id) : [];

      inTransaction(repo.db, () => {
        const seen = new Set<string>();
        for (const tx of txs) {
          repo.upsertTransaction(toTransactionRow(tx, account.type, account.currencyCode, startedAt));
          seen.add(tx.id);
        }
        for (const id of repo.pendingTransactionIds(account.id, from ?? "")) {
          if (!seen.has(id)) {
            repo.deleteTransaction(id);
            result.removed++;
          }
        }
        if (account.type === "CREDIT") {
          repo.replaceBills(account.id, bills.map((b) => toBillRow(b, account.id, startedAt)));
        }
        repo.setLastSync(account.id, startedAt);
      });

      result.accounts++;
      result.upserted += txs.length;
    }
  }

  // Transferencias entre contas proprias (saida numa, entrada na outra) viram internas.
  inTransaction(repo.db, () => refreshTransferPairs(repo));

  result.finishedAt = now().toISOString();
  return result;
}
