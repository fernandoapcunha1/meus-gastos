/**
 * Endereco da API e token, guardados no armazenamento seguro do Android (expo-secure-store).
 * Nunca ficam no codigo nem no repositorio.
 */
import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type ApiSettings = { url: string; token: string };

const KEY = "meus-gastos.api";

type SettingsState = {
  loading: boolean;
  settings: ApiSettings | null;
  save: (s: ApiSettings) => Promise<void>;
  clear: () => Promise<void>;
};

const SettingsContext = createContext<SettingsState | null>(null);

/** Aceita o JSON do QR ({"url","token"}); remove barra final da URL. */
export function parseSettings(raw: string): ApiSettings | null {
  try {
    const data = JSON.parse(raw) as Partial<ApiSettings>;
    if (typeof data.url !== "string" || typeof data.token !== "string") return null;
    return normalize({ url: data.url, token: data.token });
  } catch {
    return null;
  }
}

export function normalize(s: ApiSettings): ApiSettings | null {
  const url = s.url.trim().replace(/\/+$/, "");
  const token = s.token.trim();
  if (!/^https?:\/\/[^\s/]+/.test(url) || token.length < 32) return null;
  return { url, token };
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<ApiSettings | null>(null);

  useEffect(() => {
    SecureStore.getItemAsync(KEY)
      .then((raw) => setSettings(raw ? parseSettings(raw) : null))
      .finally(() => setLoading(false));
  }, []);

  const save = useCallback(async (s: ApiSettings) => {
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
