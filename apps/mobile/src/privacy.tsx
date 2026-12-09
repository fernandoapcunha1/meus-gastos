import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { money as formatMoney } from "./format";

const KEY = "hide_values";
export const HIDDEN_MONEY = "R$ ••••";

const PrivacyContext = createContext<{ hidden: boolean; toggle: () => void }>({ hidden: false, toggle: () => {} });

/** Guarda se os valores em dinheiro estao ocultos (lembra entre aberturas do app). */
export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    SecureStore.getItemAsync(KEY).then((v) => setHidden(v === "1")).catch(() => {});
  }, []);
  const toggle = useCallback(() => {
    const next = !hidden;
    setHidden(next);
    void SecureStore.setItemAsync(KEY, next ? "1" : "0");
  }, [hidden]);
  return <PrivacyContext.Provider value={{ hidden, toggle }}>{children}</PrivacyContext.Provider>;
}

export const usePrivacy = () => useContext(PrivacyContext);

/** Igual a `money()` do format, mas mostra "R$ ••••" quando os valores estao ocultos. */
export function useMoney() {
  const { hidden } = usePrivacy();
  return useCallback(
    (value: number, opts?: { signed?: boolean }) => (hidden ? HIDDEN_MONEY : formatMoney(value, opts)),
    [hidden],
  );
}
