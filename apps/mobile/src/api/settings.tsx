/**
 * Credenciais da Pluggy (client id/secret e as conexoes), guardadas no armazenamento seguro
 * do Android (expo-secure-store). Nunca ficam no codigo nem no repositorio.
 */
import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type PluggySettings = { clientId: string; clientSecret: string; itemIds: string[] };

/** Conteudo do QR do PC (npm run pair). */
export type PairPayload = { pluggy: PluggySettings; backupUrl?: string };

const KEY = "meus-gastos.pluggy";

type SettingsState = {
  loading: boolean;
  settings: PluggySettings | null;
  save: (s: PluggySettings) => Promise<void>;
  clear: () => Promise<void>;
};

const SettingsContext = createContext<SettingsState | null>(null);

export function normalize(s: { clientId: string; clientSecret: string; itemIds: string[] | string }): PluggySettings | null {
  const clientId = s.clientId.trim();
  const clientSecret = s.clientSecret.trim();
  const ids = Array.isArray(s.itemIds) ? s.itemIds : s.itemIds.split(/[\s,;]+/);
  const itemIds = [...new Set(ids.map((i) => i.trim()).filter(Boolean))];
  if (clientId.length < 8 || clientSecret.length < 8 || itemIds.length === 0) return null;
  return { clientId, clientSecret, itemIds };
}

export function parsePair(raw: string): PairPayload | null {
  try {
    const data = JSON.parse(raw) as Partial<PairPayload>;
    const p = data.pluggy;
    if (!p || typeof p.clientId !== "string" || typeof p.clientSecret !== "string" || !Array.isArray(p.itemIds)) return null;
    const pluggy = normalize(p);
    if (!pluggy) return null;
    const backupUrl = typeof data.backupUrl === "string" && /^https?:\/\//.test(data.backupUrl) ? data.backupUrl : undefined;
    return { pluggy, backupUrl };
  } catch {
    return null;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<PluggySettings | null>(null);

  useEffect(() => {
    SecureStore.getItemAsync(KEY)
      .then((raw) => setSettings(raw ? normalize(JSON.parse(raw) as PluggySettings) : null))
      .catch(() => setSettings(null))
      .finally(() => setLoading(false));
  }, []);

  const save = useCallback(async (s: PluggySettings) => {
    await SecureStore.setItemAsync(KEY, JSON.stringify(s));
    setSettings(s);
  }, []);

  const clear = useCallback(async () => {
    await SecureStore.deleteItemAsync(KEY);
    setSettings(null);
  }, []);

  return (
    <SettingsContext.Provider value={{ loading, settings, save, clear }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsState {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings precisa estar dentro de <SettingsProvider>");
  return ctx;
}
