/** Como exibir contas, vales e categorias (cores, icones, nomes). */
import { GROUPS, type Account, type GroupKey } from "@meus-gastos/shared";
import type { IconName } from "./components/ui";
import { palette } from "./theme";

export const VALE_IDS = { refeicao: "vale-refeicao", alimentacao: "vale-alimentacao" } as const;

export function isVale(accountId: string): boolean {
  return accountId === VALE_IDS.refeicao || accountId === VALE_IDS.alimentacao;
}

export function institutionColor(institution?: string): string {
  return (institution && palette.institutions[institution]) || palette.brand;
}

/** Conta criada pelo usuario (nao veio da Pluggy e nao e um dos vales). */
export function isManualAccount(account?: Pick<Account, "id" | "source">): boolean {
  return !!account && account.source === "manual" && !isVale(account.id);
}

/** Cor fixa por conta manual, escolhida pelo id (a mesma conta sempre tem a mesma cor). */
function manualColor(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return palette.manual[h % palette.manual.length];
}

export function accountColor(account?: Pick<Account, "id" | "institution" | "source">): string {
  if (!account) return "#87969b";
  if (account.id === VALE_IDS.refeicao) return palette.refeicao;
  if (account.id === VALE_IDS.alimentacao) return palette.alimentacao;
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

/** Cor fixa do grupo: "Mercado" e verde em qualquer lista ou grafico. */
export function groupColor(group: GroupKey): string {
  return GROUPS[group].color;
}

export function groupLabel(group: GroupKey): string {
  return GROUPS[group].label;
}
