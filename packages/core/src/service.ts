import type {
  Account, CardSummary, Investment, ItemStatus, MonthSummary, NewManualTransaction, RecurringExpense,
  SavingsMonth, SyncResult, Transaction, TransactionPatch,
} from "@meus-gastos/shared";
import { isGroupKey } from "@meus-gastos/shared";
import type { Repository, TransactionFilter } from "./db/repository";
import { recurringExpenses, savingsHistory } from "./insights";
import { createManualTransaction, ManualEntryError } from "./manual";
import type { PluggyClient } from "./pluggy/client";
import { toItemStatus } from "./pluggy/mappers";
import { syncAll } from "./sync";

export type ServiceDeps = {
  repo: Repository;
  /** Sem Pluggy configurada, tudo funciona com os dados locais; so a sync fica indisponivel. */
  pluggy?: Pick<PluggyClient, "getItem" | "listAccounts" | "listTransactions" | "listInvestments" | "listBills">;
  itemIds?: string[];
  /** Gerador de id dos lancamentos manuais (no celular, o do expo-crypto). */
  newId?: () => string;
};

/**
 * Tudo o que o app faz, sem HTTP: a API (Fastify) e o app no celular chamam os mesmos metodos.
 * Erros de validacao sao ManualEntryError (status 400/404).
 */
export class MeusGastos {
  readonly repo: Repository;
  private running?: Promise<SyncResult>;

  constructor(private readonly deps: ServiceDeps) {
    this.repo = deps.repo;
  }

  get canSync(): boolean {
    return !!this.deps.pluggy && (this.deps.itemIds?.length ?? 0) > 0;
  }

  accounts(): Account[] {
    return this.repo.listAccounts();
  }

  summary(month: string): MonthSummary {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new ManualEntryError("Mes invalido.", 400);
    return this.repo.monthSummary(month);
  }

  cards(): CardSummary[] {
    return this.repo.cardSummaries();
  }

  investments(all = false): Investment[] {
    return this.repo.listInvestments({ all });
  }

  transactions(filter: TransactionFilter = {}): Transaction[] {
    return this.repo.listTransactions(filter);
  }

  transaction(id: string): Transaction {
    const t = this.repo.getTransaction(id);
    if (!t) throw new ManualEntryError("Transacao nao encontrada.", 404);
    return t;
  }

  similarCount(id: string): number {
    return this.repo.countSimilar(id);
  }

  patchTransaction(id: string, patch: TransactionPatch): Transaction {
    if (patch.group != null && !isGroupKey(patch.group)) throw new ManualEntryError("Grupo invalido.", 400);
    const updated = this.repo.patchTransaction(id, patch);
    if (!updated) throw new ManualEntryError("Transacao nao encontrada.", 404);
    return updated;
  }

  goal(): number {
    return this.repo.getSavingsGoal();
  }

  setGoal(monthly: number): number {
    if (!Number.isFinite(monthly) || monthly < 0 || monthly > 10_000_000) {
      throw new ManualEntryError("Meta invalida.", 400);
    }
    this.repo.setSavingsGoal(monthly);
    return this.repo.getSavingsGoal();
  }

  savings(months = 12): SavingsMonth[] {
    return savingsHistory(this.repo, Math.min(Math.max(Math.trunc(months), 1), 36));
  }

  recurring(): RecurringExpense[] {
    return recurringExpenses(this.repo);
  }

  createManual(input: NewManualTransaction): Transaction {
    const okDate = /^\d{4}-\d{2}-\d{2}$/.test(input.date) && !Number.isNaN(Date.parse(input.date));
    const desc = input.description?.trim() ?? "";
    if (!["credit", "expense"].includes(input.kind) || !okDate || !desc || desc.length > 200) {
      throw new ManualEntryError("Lancamento invalido.", 400);
    }
    if (!(input.amount > 0 && input.amount <= 1_000_000)) throw new ManualEntryError("Valor invalido.", 400);
    return createManualTransaction(this.repo, input, undefined, this.deps.newId);
  }

  deleteManual(id: string): void {
    if (!this.repo.deleteManualTransaction(id)) throw new ManualEntryError("Lancamento manual nao encontrado.", 404);
  }

  async items(): Promise<ItemStatus[]> {
    const { pluggy, itemIds = [] } = this.deps;
    if (!pluggy) return [];
    const items = await Promise.all(itemIds.map((id) => pluggy.getItem(id)));
    return items.map(toItemStatus);
  }

  /** Uma sync por vez: chamadas simultaneas recebem o resultado da que ja esta rodando. */
  sync(): Promise<SyncResult> {
    const { pluggy, itemIds = [] } = this.deps;
    if (!pluggy || itemIds.length === 0) return Promise.reject(new Error("Pluggy nao configurada."));
    this.running ??= syncAll({ pluggy, repo: this.repo, itemIds }).finally(() => {
      this.running = undefined;
    });
    return this.running;
  }
}
