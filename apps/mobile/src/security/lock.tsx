import * as Crypto from "expo-crypto";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";

const PIN_HASH = "lock_pin_hash";
const PIN_SALT = "lock_pin_salt";
const PIN_LEN = "lock_pin_len";
const BIO = "lock_bio";
const SKIPPED = "lock_skipped";

/** Tempo em segundo plano antes de pedir o PIN de novo. */
const RELOCK_AFTER_MS = 60_000;

export type LockState = "loading" | "setup" | "locked" | "unlocked";

type LockContextValue = {
  state: LockState;
  hasPin: boolean;
  pinLength: number;
  bioEnabled: boolean;
  bioAvailable: boolean;
  /** Abre a tela de criar/trocar PIN. */
  startSetup: () => void;
  cancelSetup: () => void;
  skipSetup: () => Promise<void>;
  savePin: (pin: string, useBio: boolean) => Promise<void>;
  checkPin: (pin: string) => Promise<boolean>;
  unlockWithBio: () => Promise<boolean>;
  setBioEnabled: (on: boolean) => Promise<void>;
  removePin: () => Promise<void>;
};

const LockContext = createContext<LockContextValue | null>(null);

async function hash(pin: string, salt: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

export function LockProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LockState>("loading");
  const [hasPin, setHasPin] = useState(false);
  const [pinLength, setPinLength] = useState(4);
  const [bioEnabled, setBio] = useState(false);
  const [bioAvailable, setBioAvailable] = useState(false);
  const backgroundAt = useRef<number | null>(null);

  useEffect(() => {
    (async () => {
      const [pinHash, len, bio, skipped, hw, enrolled] = await Promise.all([
        SecureStore.getItemAsync(PIN_HASH),
        SecureStore.getItemAsync(PIN_LEN),
        SecureStore.getItemAsync(BIO),
        SecureStore.getItemAsync(SKIPPED),
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
      ]);
      setBioAvailable(hw && enrolled);
      setBio(bio === "1" && hw && enrolled);
      setHasPin(!!pinHash);
      if (len) setPinLength(Number(len));
      setState(pinHash ? "locked" : skipped === "1" ? "unlocked" : "setup");
    })().catch(() => setState("setup"));
  }, []);

  // Bloqueia de novo se o app ficou em segundo plano por mais de um minuto.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "background") backgroundAt.current = Date.now();
      if (next === "active" && backgroundAt.current != null) {
        const away = Date.now() - backgroundAt.current;
        backgroundAt.current = null;
        if (hasPin && away > RELOCK_AFTER_MS) setState((s) => (s === "unlocked" ? "locked" : s));
      }
    });
    return () => sub.remove();
  }, [hasPin]);

  const savePin = useCallback(async (pin: string, useBio: boolean) => {
    const salt = Array.from(Crypto.getRandomBytes(16), (b) => b.toString(16).padStart(2, "0")).join("");
    await SecureStore.setItemAsync(PIN_SALT, salt);
    await SecureStore.setItemAsync(PIN_HASH, await hash(pin, salt));
    await SecureStore.setItemAsync(PIN_LEN, String(pin.length));
    await SecureStore.setItemAsync(BIO, useBio ? "1" : "0");
    await SecureStore.deleteItemAsync(SKIPPED);
    setHasPin(true);
    setPinLength(pin.length);
    setBio(useBio);
    setState("unlocked");
  }, []);

  const checkPin = useCallback(async (pin: string) => {
    const [salt, stored] = await Promise.all([SecureStore.getItemAsync(PIN_SALT), SecureStore.getItemAsync(PIN_HASH)]);
    if (!salt || !stored) return false;
    const ok = (await hash(pin, salt)) === stored;
    if (ok) setState("unlocked");
    return ok;
  }, []);

  const unlockWithBio = useCallback(async () => {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: "Desbloquear Minhas Finanças",
      cancelLabel: "Usar PIN",
      disableDeviceFallback: true,
    });
    if (r.success) setState("unlocked");
    return r.success;
  }, []);

  const value: LockContextValue = {
    state, hasPin, pinLength, bioEnabled, bioAvailable, savePin, checkPin, unlockWithBio,
    startSetup: () => setState("setup"),
    cancelSetup: () => setState("unlocked"),
    skipSetup: async () => {
      await SecureStore.setItemAsync(SKIPPED, "1");
      setState("unlocked");
    },
    setBioEnabled: async (on) => {
      if (on) {
        const r = await LocalAuthentication.authenticateAsync({ promptMessage: "Confirme sua digital", disableDeviceFallback: true, cancelLabel: "Cancelar" });
        if (!r.success) return;
      }
      await SecureStore.setItemAsync(BIO, on ? "1" : "0");
      setBio(on);
    },
    removePin: async () => {
      await Promise.all([PIN_HASH, PIN_SALT, PIN_LEN, BIO].map((k) => SecureStore.deleteItemAsync(k)));
      await SecureStore.setItemAsync(SKIPPED, "1");
      setHasPin(false);
      setBio(false);
      setState("unlocked");
    },
  };
  return <LockContext.Provider value={value}>{children}</LockContext.Provider>;
}

export function useLock() {
  const ctx = useContext(LockContext);
  if (!ctx) throw new Error("useLock fora do LockProvider");
  return ctx;
}
