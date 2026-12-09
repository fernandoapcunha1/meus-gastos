import type {
  Account, CardSummary, Investment, MonthSummary, NewManualTransaction, RecurringExpense, SavingsMonth,
  SyncResult, Transaction, TransactionPatch,
} from "@meus-gastos/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";
import { useSettings } from "./settings";

function useApi() {
  const { settings } = useSettings();
  return {
    enabled: settings !== null,
    get: <T,>(path: string) => apiFetch<T>(settings!, path),
    send: <T,>(method: string, path: string, body?: unknown) => apiFetch<T>(settings!, path, { method, body }),
  };
}

export function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function useAccounts() {
  const api = useApi();
  return useQuery({ queryKey: ["accounts"], queryFn: () => api.get<Account[]>("/api/accounts"), enabled: api.enabled });
}

export function useCards() {
  const api = useApi();
  return useQuery({ queryKey: ["cards"], queryFn: () => api.get<CardSummary[]>("/api/cards"), enabled: api.enabled });
}

export function useInvestments() {
  const api = useApi();
  return useQuery({ queryKey: ["investments"], queryFn: () => api.get<Investment[]>("/api/investments"), enabled: api.enabled });
}

export function useSummary(month = currentMonth()) {
  const api = useApi();
  return useQuery({
    queryKey: ["summary", month],
    queryFn: () => api.get<MonthSummary>(`/api/summary?month=${month}`),
    enabled: api.enabled,
  });
}

export type TxFilter = { accountId?: string; from?: string; to?: string; limit?: number };

export function useTransactions(filter: TxFilter = {}) {
  const api = useApi();
  const qs = new URLSearchParams(
    Object.entries(filter).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]),
  ).toString();
  return useQuery({
    queryKey: ["transactions", filter],
    queryFn: () => api.get<Transaction[]>(`/api/transactions${qs ? `?${qs}` : ""}`),
    enabled: api.enabled,
  });
}

/** Depois de qualquer alteracao, recarrega tudo que depende das transacoes. */
function useInvalidateAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

export function useCreateManual() {
  const api = useApi();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (body: NewManualTransaction) => api.send<Transaction>("POST", "/api/manual-transactions", body),
    onSuccess: invalidate,
  });
}

export function useDeleteManual() {
  const api = useApi();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => api.send<void>("DELETE", `/api/manual-transactions/${encodeURIComponent(id)}`),
    onSuccess: invalidate,
  });
}

export function useSync() {
  const api = useApi();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: () => api.send<SyncResult>("POST", "/api/sync"),
    onSuccess: invalidate,
  });
}

export function useTransaction(id: string) {
  const api = useApi();
  return useQuery({
    queryKey: ["transaction", id],
    queryFn: () => api.get<Transaction>(`/api/transactions/${encodeURIComponent(id)}`),
    enabled: api.enabled,
  });
}

export function useSimilarCount(id: string) {
  const api = useApi();
  return useQuery({
    queryKey: ["similar", id],
    queryFn: () => api.get<{ count: number }>(`/api/transactions/${encodeURIComponent(id)}/similar`),
    enabled: api.enabled,
  });
}

export function usePatchTransaction() {
  const api = useApi();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TransactionPatch }) =>
      api.send<Transaction>("PATCH", `/api/transactions/${encodeURIComponent(id)}`, patch),
    onSuccess: invalidate,
  });
}

export function useSavings(months = 12) {
  const api = useApi();
  return useQuery({
    queryKey: ["savings", months],
    queryFn: () => api.get<SavingsMonth[]>(`/api/savings?months=${months}`),
    enabled: api.enabled,
  });
}

export function useRecurring() {
  const api = useApi();
  return useQuery({ queryKey: ["recurring"], queryFn: () => api.get<RecurringExpense[]>("/api/recurring"), enabled: api.enabled });
}

export function useSetGoal() {
  const api = useApi();
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (monthly: number) => api.send<{ monthly: number }>("PUT", "/api/goal", { monthly }),
    onSuccess: invalidate,
  });
}

/** Testa endereco + token antes de salvar. */
export async function testConnection(url: string, token: string): Promise<void> {
  await apiFetch<unknown>({ url, token }, "/api/accounts");
}
