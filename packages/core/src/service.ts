import type {
  Account, CardSummary, GroupKey, Investment, ItemStatus, MonthSummary, PeriodReport, NewManualAccount, NewManualTransaction,
  RecurringExpense, SavingsMonth, SyncResult, Transaction, TransactionPatch,
} from "@meus-gastos/shared";
import { autoGroup, isGroupKey, normalizeDescription } from "@meus-gastos/shared";
import type { Repository, TransactionFilter } from "./db/repository";
import { inTransaction } from "./db/sql";
import { addMonths, recurringExpenses, savingsHistory } from "./insights";
import { createManualTransaction, ManualEntryError } from "./manual";
import { statementIds, type StatementLine } from "./statement";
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

  /** Relatorio de `from` a `to` (yyyy-mm-dd). */
  report(from: string, to: string): PeriodReport {
    return this.repo.periodReport(from, to);
  }

  /** Gastos de um grupo no periodo (detalhe da categoria). */
  groupExpenses(group: GroupKey, from: string, to: string): Transaction[] {
    return this.repo.groupExpenses(group, from, to);
  }

  /** Gasto do grupo nos `count` meses ate `month` (inclusive), do mais antigo ao mais recente. */
  groupHistory(group: GroupKey, month: string, count = 6): { month: string; total: number }[] {
    return Array.from({ length: count }, (_, i) => {
      const m = addMonths(month, i - count + 1);
      return { month: m, total: Math.max(0, this.repo.monthTotals(m).byGroup.get(group) ?? 0) / 100 };
    });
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

  /**
   * Cria um lancamento manual. Se o grupo escolhido for diferente do sugerido, o app aprende:
   * grava uma regra para a descricao, e os proximos lancamentos parecidos ja vem nesse grupo.
   */
  createManual(input: NewManualTransaction): Transaction {
    const okDate = /^\d{4}-\d{2}-\d{2}$/.test(input.date) && !Number.isNaN(Date.parse(input.date));
    const desc = input.description?.trim() ?? "";
    if (!["credit", "expense"].includes(input.kind) || !okDate || !desc || desc.length > 200) {
      throw new ManualEntryError("Lancamento invalido.", 400);
    }
    if (!(input.amount > 0 && input.amount <= 1_000_000)) throw new ManualEntryError("Valor invalido.", 400);
    if (input.group !== undefined && !isGroupKey(input.group)) throw new ManualEntryError("Grupo invalido.", 400);

    const { group, ...rest } = input;
    if (!group || group === this.suggestGroup(desc, input.kind, input.accountId)) {
      return createManualTransaction(this.repo, rest, undefined, this.deps.newId);
    }
    const pattern = normalizeDescription(desc);
    // Descricao sem letras (ex.: "123") nao vira regra: o grupo fica so neste lancamento.
    if (!pattern) return createManualTransaction(this.repo, input, undefined, this.deps.newId);
    // A conta e validada antes de gravar a regra: lancamento recusado nao ensina nada.
    const created = inTransaction(this.repo.db, () => {
      const tx = createManualTransaction(this.repo, rest, undefined, this.deps.newId);
      this.repo.setRule(pattern, group);
      return tx;
    });
    return this.transaction(created.id);
  }

  /**
   * Grupo que o app sugere para um lancamento: sua regra para a descricao > palavras-chave >
   * padrao do vale > "Renda" para entradas > "Outros".
   */
  suggestGroup(description: string, kind: "credit" | "expense" = "expense", accountId?: string): GroupKey {
    const ruled = this.repo.rules().get(normalizeDescription(description));
    if (ruled) return ruled;
    const auto = autoGroup(null, accountId, description);
    return auto === "outros" && kind === "credit" ? "renda" : auto;
  }

  /**
   * Importa as linhas de um extrato numa conta manual. Importar o mesmo arquivo de novo
   * (ou um extrato com periodo repetido) nao duplica: cada linha tem um id estavel.
   * `invert` troca o sinal de todas (extratos de cartao em que compra vem positiva).
   */
  importStatement(
    accountId: string,
    lines: StatementLine[],
    { invert = false } = {},
  ): { imported: number; duplicates: number } {
    const account = this.repo.getAccount(accountId);
    if (!account || account.source !== "manual") throw new ManualEntryError("Escolha uma conta manual.", 400);
    const ids = statementIds(accountId, lines);
    const at = new Date().toISOString();
    let imported = 0;
    inTransaction(this.repo.db, () => {
      lines.forEach((l, i) => {
        const cents = Math.round((invert ? -l.amount : l.amount) * 100);
        if (cents === 0 || !/^\d{4}-\d{2}-\d{2}$/.test(l.date)) return;
        const added = this.repo.insertImportedTransaction({
          id: ids[i],
          account_id: accountId,
          date: `${l.date}T12:00:00.000Z`,
          description: l.description.trim().slice(0, 200) || "Sem descricao",
          amount_cents: cents,
          currency: account.currency,
          original_amount_cents: null,
          original_currency: null,
          status: "POSTED",
          type: cents > 0 ? "CREDIT" : "DEBIT",
          category: null,
          bill_id: null,
          bill_month: null,
          installment_number: null,
          total_installments: null,
          created_at: at,
          synced_at: at,
          source: "manual",
        });
        if (added) imported++;
      });
    });
    return { imported, duplicates: lines.length - imported };
  }

  /** Descricoes ja usadas nos lancamentos manuais (mais usadas primeiro), para autocompletar. */
  manualDescriptions(): string[] {
    return this.repo.manualDescriptions();
  }

  /** Cria uma conta manual (carteira, conta de banco sem Pluggy...). */
  createAccount(input: NewManualAccount): Account {
    const name = input.name?.trim() ?? "";
    if (!name || name.length > 40) throw new ManualEntryError("Nome invalido.", 400);
    const opening = input.openingBalance ?? 0;
    if (!Number.isFinite(opening) || Math.abs(opening) > 100_000_000) throw new ManualEntryError("Saldo invalido.", 400);
    const newId = this.deps.newId ?? (() => globalThis.crypto.randomUUID());
    const id = `manual-acc-${newId()}`;
    this.repo.insertManualAccount(id, name, Math.round(opening * 100), new Date().toISOString());
    return this.accounts().find((a) => a.id === id)!;
  }

  /** Ajusta o saldo atual de uma conta manual (sem criar lancamento nem contar como entrada/gasto). */
  setAccountBalance(id: string, balance: number): Account {
    const account = this.repo.getAccount(id);
    if (!account || account.source !== "manual") throw new ManualEntryError("Conta manual nao encontrada.", 404);
    if (!Number.isFinite(balance) || Math.abs(balance) > 100_000_000) throw new ManualEntryError("Saldo invalido.", 400);
    this.repo.setManualBalance(id, Math.round(balance * 100));
    return this.accounts().find((a) => a.id === id)!;
  }

  /** Apaga uma conta manual com todos os lancamentos dela. */
  deleteAccount(id: string): void {
    if (!inTransaction(this.repo.db, () => this.repo.deleteManualAccount(id))) throw new ManualEntryError("Conta manual nao encontrada.", 404);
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
