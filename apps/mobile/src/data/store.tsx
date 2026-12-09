/**
 * Dados do app, todos no celular: banco SQLite local + nucleo (@meus-gastos/core).
 * Sincroniza com a Pluggy ao abrir o app (e ao voltar para ele) se a ultima sync tiver
 * mais de 1 hora, e faz um backup criptografado por dia.
 */
import { MeusGastos, PluggyClient, Repository } from "@meus-gastos/core";
import type { SyncResult } from "@meus-gastos/shared";
import { useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import type { SQLiteDatabase } from "expo-sqlite";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, AppState } from "react-native";
import { useSettings, type PluggySettings } from "../api/settings";
import { createBackup, getPassphrase, hasRecentBackup } from "./backup";
import { openLocalDatabase, restoreFromBytes } from "./db";

const AUTO_SYNC_AFTER_MS = 60 * 60 * 1000;
const BACKUP_EVERY_MS = 24 * 60 * 60 * 1000;
const LAST_SYNC = "last_sync_at";
const NO_BANK = "use_without_bank";

type DataState = {
  svc: MeusGastos;
  raw: SQLiteDatabase;
  syncing: boolean;
  lastSyncAt?: string;
  lastSyncError?: string;
  /** Sincroniza agora com a Pluggy e recarrega as telas. */
  runSync: () => Promise<SyncResult>;
  /** Troca todos os dados do celular pelo banco de um backup (ja decifrado). */
  restore: (plain: Uint8Array) => { transactions: number };
  /** Backup agora (precisa da senha de backup). */
  backupNow: () => Promise<void>;
  /** Usuario escolheu usar so com lancamentos manuais, sem conectar a Pluggy. */
  withoutBank: boolean;
  setWithoutBank: (v: boolean) => void;
};

const DataContext = createContext<DataState | null>(null);

export function pluggyClient(s: PluggySettings): PluggyClient {
  return new PluggyClient({ clientId: s.clientId, clientSecret: s.clientSecret });
}

export function DataProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const qc = useQueryClient();
  const [opened] = useState(() => openLocalDatabase());
  const svc = useMemo(
    () =>
      new MeusGastos({
        repo: new Repository(opened.db),
        pluggy: settings ? pluggyClient(settings) : undefined,
        itemIds: settings?.itemIds,
        newId: () => Crypto.randomUUID(),
      }),
    [opened, settings],
  );
  const [syncing, setSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState(() => svc.repo.getSetting(LAST_SYNC));
  const [lastSyncError, setLastSyncError] = useState<string>();
  const backingUp = useRef(false);
  const [withoutBank, setWithoutBankState] = useState(() => svc.repo.getSetting(NO_BANK) === "1");
  const setWithoutBank = useCallback(
    (v: boolean) => {
      svc.repo.setSetting(NO_BANK, v ? "1" : "0");
      setWithoutBankState(v);
    },
    [svc],
  );

  const backupNow = useCallback(async () => {
    const pass = await getPassphrase();
    if (!pass) throw new Error("Defina a senha de backup nas Configuracoes.");
    await createBackup(opened.raw, pass);
  }, [opened]);

  /** Um backup por dia, sem travar a abertura (comeca alguns segundos depois). */
  const dailyBackup = useCallback(() => {
    if (backingUp.current || hasRecentBackup(BACKUP_EVERY_MS - 60_000)) return;
    backingUp.current = true;
    setTimeout(() => {
      backupNow()
        .catch(() => {})
        .finally(() => (backingUp.current = false));
    }, 3000);
  }, [backupNow]);

  const runSync = useCallback(async () => {
    setSyncing(true);
    try {
      const r = await svc.sync();
      const at = new Date().toISOString();
      svc.repo.setSetting(LAST_SYNC, at);
      setLastSyncAt(at);
      setLastSyncError(undefined);
      await qc.invalidateQueries();
      return r;
    } catch (e) {
      setLastSyncError(e instanceof Error ? e.message : String(e));
      throw e;
    } finally {
      setSyncing(false);
    }
  }, [svc, qc]);

  // Ao abrir (e ao voltar para o app): sync se estiver desatualizado, e backup do dia.
  useEffect(() => {
    const check = () => {
      dailyBackup();
      if (!svc.canSync) return;
      const last = svc.repo.getSetting(LAST_SYNC);
      if (!last || Date.now() - Date.parse(last) > AUTO_SYNC_AFTER_MS) void runSync().catch(() => {});
    };
    check();
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => sub.remove();
  }, [svc, runSync, dailyBackup]);

  const restore = useCallback(
    (plain: Uint8Array) => {
      const info = restoreFromBytes(opened.raw, plain);
      setLastSyncAt(svc.repo.getSetting(LAST_SYNC));
      setWithoutBankState(svc.repo.getSetting(NO_BANK) === "1");
      void qc.invalidateQueries();
      return info;
    },
    [opened, svc, qc],
  );

  useEffect(() => {
    if (opened.recreated) {
      Alert.alert(
        "Dados do celular recriados",
        "O banco do celular estava ilegivel e foi recriado. Importe os dados de novo em Configuracoes (QR do PC ou backup).",
      );
    }
  }, [opened]);

  useEffect(() => setLastSyncAt(svc.repo.getSetting(LAST_SYNC)), [svc]);

  return (
    <DataContext.Provider value={{ svc, raw: opened.raw, syncing, lastSyncAt, lastSyncError, runSync, restore, backupNow, withoutBank, setWithoutBank }}>
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataState {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData precisa estar dentro de <DataProvider>");
  return ctx;
}
