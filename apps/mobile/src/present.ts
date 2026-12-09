/** Como exibir contas, vales e categorias (cores, icones, nomes). */
import type { Account } from "@meus-gastos/shared";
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

export function accountColor(account?: Pick<Account, "id" | "institution">): string {
  if (!account) return colors.textMuted;
  if (account.id === VALE_IDS.refeicao) return colors.refeicao;
  if (account.id === VALE_IDS.alimentacao) return colors.alimentacao;
  return institutionColor(account.institution);
}

/** "Alelo Refeicao" -> "Refeicao"; conta do Nubank com nome enorme -> "Conta Nubank". */
export function accountLabel(account?: Pick<Account, "kind" | "name" | "institution" | "subtype">): string {
  if (!account) return "";
  if (account.kind === "BENEFIT") return account.name.replace(/^Alelo /, "Vale ");
  if (account.kind === "BANK") {
    const type = account.subtype === "SAVINGS_ACCOUNT" ? "Poupanca" : "Conta";
    return `${type} ${account.institution ?? ""}`.trim();
  }
  return account.name.length <= 3 ? account.name : account.name[0] + account.name.slice(1).toLowerCase();
}

const CATEGORY_ICON: Record<string, IconName> = {
  "Taxi and ride-hailing": "car-outline",
  Transportation: "bus-outline",
  "Gas stations": "speedometer-outline",
  Parking: "car-outline",
  Groceries: "cart-outline",
  "Eating out": "restaurant-outline",
  "Food delivery": "fast-food-outline",
  "Food and drinks": "cafe-outline",
  Transfers: "swap-horizontal-outline",
  "Transfer - PIX": "flash-outline",
  "Transfer - Bank Slip": "barcode-outline",
  "Third party transfer - TED": "swap-horizontal-outline",
  "Same person transfer": "repeat-outline",
  Investments: "trending-up-outline",
  "Fixed income": "trending-up-outline",
  "Proceeds interests and dividends": "trending-up-outline",
  Services: "construct-outline",
  "Digital services": "cloud-outline",
  "Music streaming": "musical-notes-outline",
  "Video streaming": "tv-outline",
  Shopping: "bag-handle-outline",
  Clothing: "shirt-outline",
  Pharmacy: "medkit-outline",
  Healthcare: "medkit-outline",
  Optometry: "glasses-outline",
  "Pet supplies and vet": "paw-outline",
  "Wellness and fitness": "barbell-outline",
  "Sports goods": "football-outline",
  Housing: "home-outline",
  Houseware: "home-outline",
  Electricity: "flash-outline",
  Water: "water-outline",
  Internet: "wifi-outline",
  Telecommunications: "call-outline",
  Gaming: "game-controller-outline",
  Leisure: "happy-outline",
  "Cinema, theater and concerts": "film-outline",
  Bookstore: "book-outline",
  School: "school-outline",
  "Office supplies": "pencil-outline",
  Salary: "cash-outline",
  Pension: "shield-checkmark-outline",
  Insurance: "shield-checkmark-outline",
  "Credit card payment": "card-outline",
  "Credit card fees": "card-outline",
  "Bank fees": "business-outline",
  "Tax on financial operations": "receipt-outline",
  "Interests charged": "alert-circle-outline",
  "Late payment and overdraft costs": "alert-circle-outline",
  "Loans and financing": "business-outline",
  Cashback: "gift-outline",
  Gambling: "dice-outline",
  Travel: "airplane-outline",
  Vales: "ticket-outline",
};

export function categoryIcon(category?: string | null): IconName {
  return (category && CATEGORY_ICON[category]) || "pricetag-outline";
}
