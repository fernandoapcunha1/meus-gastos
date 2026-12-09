/** Como exibir contas, vales e categorias (cores, icones, nomes). */
import { GROUPS, type Account, type GroupKey } from "@meus-gastos/shared";
import type { IconName } from "./components/ui";
import { colors } from "./theme";

export const VALE_IDS = { refeicao: "vale-refeicao", alimentacao: "vale-alimentacao" } as const;

export function isVale(accountId: string): boolean {
  return accountId === VALE_IDS.refeicao || accountId === VALE_IDS.alimentacao;
}

export function institutionColor(institution?: string): string {
  if (institution === "Bradesco") return colors.bradesco;
  if (institution === "Nubank") return colors.nubank;
  return colors.primary;
}

/** Conta criada pelo usuario (nao veio da Pluggy e nao e um dos vales). */
export function isManualAccount(account?: Pick<Account, "id" | "source">): boolean {
  return !!account && account.source === "manual" && !isVale(account.id);
}

/** Cor fixa por conta manual, escolhida pelo id (a mesma conta sempre tem a mesma cor). */
function manualColor(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return colors.manual[h % colors.manual.length];
}

export function accountColor(account?: Pick<Account, "id" | "institution" | "source">): string {
  if (!account) return colors.textMuted;
  if (account.id === VALE_IDS.refeicao) return colors.refeicao;
  if (account.id === VALE_IDS.alimentacao) return colors.alimentacao;
  if (isManualAccount(account)) return manualColor(account.id);
  return institutionColor(account.institution);
}

/** "Alelo Refeicao" -> "Refeicao"; conta do Nubank com nome enorme -> "Conta Nubank". */
export function accountLabel(account?: Pick<Account, "kind" | "name" | "institution" | "subtype" | "source">): string {
  if (!account) return "";
  if (account.kind === "BENEFIT") return account.name.replace(/^Alelo /, "Vale ");
  if (account.source === "manual") return account.name;
  if (account.kind === "BANK") {
    const type = account.subtype === "SAVINGS_ACCOUNT" ? "Poupanca" : "Conta";
    return `${type} ${account.institution ?? ""}`.trim();
  }
  return account.name.length <= 3 ? account.name : account.name[0] + account.name.slice(1).toLowerCase();
}

export function groupIcon(group: GroupKey): IconName {
  return GROUPS[group].icon as IconName;
}

export function groupLabel(group: GroupKey): string {
  return GROUPS[group].label;
}
