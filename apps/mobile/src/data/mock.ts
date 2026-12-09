/**
 * Dados de EXEMPLO para desenhar as telas antes de ligar na API.
 * Nada aqui e real. Sera substituido pelas chamadas a API na etapa 4.
 */
import type { Account, Investment, Transaction } from "@meus-gastos/shared";
import { colors } from "../theme";

export type Institution = "bradesco" | "nubank";

export type AccountView = Account & { institution: Institution; limit?: number; dueDay?: number };

export const accounts: AccountView[] = [
  { id: "brad-cc", itemId: "i1", kind: "BANK", name: "Conta Bradesco", balance: 3842.17, currency: "BRL", source: "pluggy", institution: "bradesco" },
  { id: "nu-cc", itemId: "i2", kind: "BANK", name: "Conta Nubank", balance: 615.4, currency: "BRL", source: "pluggy", institution: "nubank" },
  { id: "brad-card", itemId: "i1", kind: "CREDIT", name: "Visa Signature", balance: 1287.9, currency: "BRL", source: "pluggy", institution: "bradesco", limit: 8000, dueDay: 10 },
  { id: "nu-card", itemId: "i2", kind: "CREDIT", name: "Nubank Platinum", balance: 2140.35, currency: "BRL", source: "pluggy", institution: "nubank", limit: 6500, dueDay: 15 },
];

export const investments: (Investment & { institution: Institution })[] = [
  { id: "inv1", itemId: "i1", name: "CDB Bradesco Liquidez", type: "FIXED_INCOME", subtype: "CDB", balance: 18450.32, currency: "BRL", rate: 100, rateType: "CDI", institution: "bradesco" },
  { id: "inv2", itemId: "i1", name: "CDB Bradesco 2028", type: "FIXED_INCOME", subtype: "CDB", balance: 12000, currency: "BRL", rate: 104, rateType: "CDI", dueDate: "2028-03-15T00:00:00.000Z", institution: "bradesco" },
  { id: "inv3", itemId: "i1", name: "CDB Bradesco 2027", type: "FIXED_INCOME", subtype: "CDB", balance: 5230.1, currency: "BRL", rate: 102, rateType: "CDI", dueDate: "2027-08-01T00:00:00.000Z", institution: "bradesco" },
  { id: "inv4", itemId: "i2", name: "Caixinha Nubank", type: "FIXED_INCOME", subtype: "CDB", balance: 1320.77, currency: "BRL", rate: 100, rateType: "CDI", institution: "nubank" },
];

export const institutionColor: Record<Institution, string> = {
  bradesco: colors.bradesco,
  nubank: colors.nubank,
};

function daysAgo(n: number, hour = 12): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

let seq = 0;
function tx(accountId: string, days: number, description: string, amount: number, category: string, extra: Partial<Transaction> = {}): Transaction {
  return { id: `t${++seq}`, accountId, description, amount, currency: "BRL", date: daysAgo(days), status: "POSTED", category, source: "pluggy", ...extra };
}

export const transactions: Transaction[] = [
  tx("nu-card", 0, "iFood", -54.9, "Delivery", { status: "PENDING" }),
  tx("brad-card", 0, "Posto Shell", -210, "Transporte"),
  tx("nu-card", 1, "Uber", -23.4, "Transporte"),
  tx("brad-cc", 1, "PIX recebido - Joao", 150, "Transferencias"),
  tx("nu-card", 2, "Netflix", -55.9, "Assinaturas"),
  tx("brad-card", 2, "Magazine Luiza", -189.9, "Compras", { installment: { number: 3, total: 10 } }),
  tx("brad-cc", 3, "Conta de luz", -187.32, "Moradia"),
  tx("nu-card", 4, "Spotify", -21.9, "Assinaturas"),
  tx("nu-card", 4, "Amazon", -32.17, "Compras", { originalAmount: -5.99, originalCurrency: "USD" }),
  tx("brad-cc", 5, "Salario", 6200, "Salario"),
  tx("brad-card", 6, "Farmacia Drogasil", -64.8, "Saude"),
  tx("nu-cc", 7, "PIX enviado - Aluguel", -1500, "Moradia"),
  tx("brad-cc", 8, "Internet Vivo", -119.99, "Moradia"),
  tx("nu-card", 9, "Cinema", -68, "Lazer"),
];

export const categoryIcon: Record<string, string> = {
  Delivery: "fast-food-outline",
  Transporte: "car-outline",
  Transferencias: "swap-horizontal-outline",
  Assinaturas: "repeat-outline",
  Compras: "bag-handle-outline",
  Moradia: "home-outline",
  Salario: "cash-outline",
  Saude: "medkit-outline",
  Lazer: "film-outline",
  Mercado: "cart-outline",
  Restaurante: "restaurant-outline",
};
