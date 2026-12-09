/**
 * Hooks de dados das telas. Mesmos nomes de quando havia API: agora leem o banco do celular
 * pelo nucleo (@meus-gastos/core), sem rede. So a sync fala com a Pluggy.
 */
import type { GroupKey, NewManualAccount, NewManualTransaction, Source, TransactionPatch } from "@meus-gastos/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert } from "react-native";
import { pluggyClient, useData } from "../data/store";
import type { PluggySettings } from "./settings";

export function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function useAccounts() {
  const { svc } = useData();
  return useQuery({ queryKey: ["accounts"], queryFn: async () => svc.accounts() });
}

export function useCards() {
  const { svc } = useData();
  return useQuery({ queryKey: ["cards"], queryFn: async () => svc.cards() });
}

export function useInvestments() {
  const { svc } = useData();
  return useQuery({ queryKey: ["investments"], queryFn: async () => svc.investments() });
}

export function useSummary(month = currentMonth()) {
  const { svc } = useData();
  return useQuery({ queryKey: ["summary", month], queryFn: async () => svc.summary(month) });
}

/** Relatorio de `from` a `to` (yyyy-mm-dd): aba Relatorios. */
export function useReport(from: string, to: string) {
  const { svc } = useData();
  return useQuery({ queryKey: ["report", from, to], queryFn: async () => svc.report(from, to) });
}

/** Gasto do grupo nos 6 meses ate `month`. */
export function useGroupHistory(group: GroupKey, month: string) {
  const { svc } = useData();
  return useQuery({ queryKey: ["groupHistory", group, month], queryFn: async () => svc.groupHistory(group, month, 6) });
}

export function useGroupExpenses(group: GroupKey, from: string, to: string) {
  const { svc } = useData();
  return useQuery({ queryKey: ["groupExpenses", group, from, to], queryFn: async () => svc.groupExpenses(group, from, to) });
}

export type TxFilter = { accountId?: string; from?: string; to?: string; limit?: number; source?: Source };

export function useTransactions(filter: TxFilter = {}) {
  const { svc } = useData();
  return useQuery({ queryKey: ["transactions", filter], queryFn: async () => svc.transactions(filter) });
}

/** Depois de qualquer alteracao, recarrega tudo que depende das transacoes. */
function useInvalidateAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

export function useCreateManual() {
  const { svc } = useData();
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: async (body: NewManualTransaction) => svc.createManual(body), onSuccess: invalidate });
}

export function useDeleteManual() {
  const { svc } = useData();
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: async (id: string) => svc.deleteManual(id), onSuccess: invalidate });
}

export function useManualDescriptions() {
  const { svc } = useData();
  return useQuery({ queryKey: ["manual-descriptions"], queryFn: async () => svc.manualDescriptions() });
}

export function useCreateAccount() {
  const { svc } = useData();
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: async (body: NewManualAccount) => svc.createAccount(body), onSuccess: invalidate });
}

export function useSetAccountBalance() {
  const { svc } = useData();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: async ({ id, balance }: { id: string; balance: number }) => svc.setAccountBalance(id, balance),
    onSuccess: invalidate,
  });
}

export function useDeleteAccount() {
  const { svc } = useData();
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: async (id: string) => svc.deleteAccount(id), onSuccess: invalidate });
}

export function useSync() {
  const { runSync } = useData();
  return useMutation({ mutationFn: () => runSync() });
}

export function useTransaction(id: string) {
  const { svc } = useData();
  return useQuery({ queryKey: ["transaction", id], queryFn: async () => svc.transaction(id) });
}

export function useSimilarCount(id: string) {
  const { svc } = useData();
  return useQuery({ queryKey: ["similar", id], queryFn: async () => ({ count: svc.similarCount(id) }) });
}

export function usePatchTransaction() {
  const { svc } = useData();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: TransactionPatch }) => svc.patchTransaction(id, patch),
    onSuccess: invalidate,
  });
}

export function useSavings(months = 12) {
  const { svc } = useData();
  return useQuery({ queryKey: ["savings", months], queryFn: async () => svc.savings(months) });
}

export function useRecurring() {
  const { svc } = useData();
  return useQuery({ queryKey: ["recurring"], queryFn: async () => svc.recurring() });
}

export function useSetGoal() {
  const { svc } = useData();
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: async (monthly: number) => ({ monthly: svc.setGoal(monthly) }), onSuccess: invalidate });
}

/**
 * Puxar para atualizar: sincroniza com a Pluggy (se configurada) e recarrega a tela.
 * Sem internet, avisa e mostra o que ja esta no celular.
 */
export function useRefresh() {
  const { svc, runSync } = useData();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      if (svc.canSync) await runSync();
      else await qc.invalidateQueries();
    } catch (e) {
      Alert.alert("Nao atualizou", e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  };
  return { refreshing, refresh: () => void refresh() };
}

/** Testa as credenciais e as conexoes antes de salvar. */
export async function testPluggy(s: PluggySettings): Promise<void> {
  const client = pluggyClient(s);
  for (const id of s.itemIds) {
    try {
      await client.getItem(id);
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 401 || status === 403) throw new Error("Client ID ou Secret recusados pela Pluggy.");
      if (status === 404) throw new Error(`Conexao nao encontrada: ${id.slice(0, 8)}...`);
      throw e;
    }
  }
}
