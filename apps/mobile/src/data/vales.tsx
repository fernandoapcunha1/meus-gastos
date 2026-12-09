/**
 * Estado dos vales (Refeicao e Alimentacao), lancados manualmente.
 * Por enquanto fica so na memoria do app (some ao fechar); na etapa 3 passa a ser salvo na API.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { colors } from "../theme";

export type BenefitId = "refeicao" | "alimentacao";

export type Benefit = { id: BenefitId; name: string; color: string; icon: string };

export const benefits: Benefit[] = [
  { id: "refeicao", name: "Alelo Refeicao", color: colors.refeicao, icon: "restaurant-outline" },
  { id: "alimentacao", name: "Alelo Alimentacao", color: colors.alimentacao, icon: "cart-outline" },
];

export type ValeEntry = {
  id: string;
  benefitId: BenefitId;
  /** credit = beneficio recebido; expense = gasto. */
  kind: "credit" | "expense";
  /** Sempre positivo; o `kind` diz se entra ou sai. */
  amount: number;
  date: string;
  description: string;
};

type NewEntry = Omit<ValeEntry, "id">;

type ValesState = {
  entries: ValeEntry[];
  add: (entry: NewEntry) => void;
  remove: (id: string) => void;
  balance: (benefitId: BenefitId) => number;
  /** Total gasto no mes corrente, por vale. */
  spentThisMonth: (benefitId: BenefitId) => number;
};

const ValesContext = createContext<ValesState | null>(null);

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

// Exemplos para visualizar a tela.
const seed: ValeEntry[] = [
  { id: "v1", benefitId: "refeicao", kind: "credit", amount: 880, date: daysAgo(9), description: "Beneficio recebido" },
  { id: "v2", benefitId: "alimentacao", kind: "credit", amount: 650, date: daysAgo(9), description: "Beneficio recebido" },
  { id: "v3", benefitId: "refeicao", kind: "expense", amount: 42.5, date: daysAgo(1), description: "Almoco - Restaurante" },
  { id: "v4", benefitId: "refeicao", kind: "expense", amount: 38.9, date: daysAgo(2), description: "Almoco - Self-service" },
  { id: "v5", benefitId: "alimentacao", kind: "expense", amount: 312.47, date: daysAgo(3), description: "Supermercado" },
  { id: "v6", benefitId: "refeicao", kind: "expense", amount: 27, date: daysAgo(4), description: "Padaria" },
];

export function ValesProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<ValeEntry[]>(seed);

  const add = useCallback((entry: NewEntry) => {
    setEntries((list) => [{ ...entry, id: `v${Date.now()}` }, ...list]);
  }, []);

  const remove = useCallback((id: string) => {
    setEntries((list) => list.filter((e) => e.id !== id));
  }, []);

  const value = useMemo<ValesState>(() => {
    const now = new Date();
    return {
      entries: [...entries].sort((a, b) => b.date.localeCompare(a.date)),
      add,
      remove,
      balance: (id) =>
        entries
          .filter((e) => e.benefitId === id)
          .reduce((sum, e) => sum + (e.kind === "credit" ? e.amount : -e.amount), 0),
      spentThisMonth: (id) =>
        entries
          .filter((e) => {
            const d = new Date(e.date);
            return e.benefitId === id && e.kind === "expense" &&
              d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
          })
          .reduce((sum, e) => sum + e.amount, 0),
    };
  }, [entries, add, remove]);

  return <ValesContext.Provider value={value}>{children}</ValesContext.Provider>;
}

export function useVales(): ValesState {
  const ctx = useContext(ValesContext);
  if (!ctx) throw new Error("useVales precisa estar dentro de <ValesProvider>");
  return ctx;
}
