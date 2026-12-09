/**
 * Atualizacao sem reinstalar (EAS Update): ao abrir o app (e ao voltar para ele, no maximo
 * a cada 30 min) procura uma versao nova, baixa e pergunta se quer reiniciar para aplicar.
 * No Expo Go e em desenvolvimento o expo-updates fica desligado e nada disso roda.
 */
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { useEffect } from "react";
import { Alert, AppState } from "react-native";

const CHECK_EVERY_MS = 30 * 60 * 1000;
let lastCheck = 0;
let asking = false;

export type UpdateResult = "disabled" | "none" | "downloaded";

/** Procura e baixa uma versao nova. Nao reinicia. */
export async function fetchUpdate(): Promise<UpdateResult> {
  if (!Updates.isEnabled) return "disabled";
  lastCheck = Date.now();
  const check = await Updates.checkForUpdateAsync();
  if (!check.isAvailable) return "none";
  await Updates.fetchUpdateAsync();
  return "downloaded";
}

export function askToRestart(): void {
  if (asking) return;
  asking = true;
  Alert.alert("Nova versao baixada", "Reinicie o app para usar a versao nova. Seus dados nao mudam.", [
    { text: "Depois", style: "cancel", onPress: () => (asking = false) },
    { text: "Reiniciar agora", onPress: () => void Updates.reloadAsync() },
  ]);
}

/** Verificacao automatica em segundo plano; erros (sem internet) sao ignorados. */
export function useAutoUpdate(): void {
  useEffect(() => {
    const run = () => {
      if (Date.now() - lastCheck < CHECK_EVERY_MS) return;
      fetchUpdate()
        .then((r) => r === "downloaded" && askToRestart())
        .catch(() => {});
    };
    run();
    const sub = AppState.addEventListener("change", (s) => s === "active" && run());
    return () => sub.remove();
  }, []);
}

/** "1.2.0 · atualizacao de 10/12/2026" ou "1.2.0 · versao do APK". */
export function versionLabel(): string {
  const version = Constants.expoConfig?.version ?? "?";
  if (!Updates.isEnabled) return `${version} · desenvolvimento`;
  if (Updates.isEmbeddedLaunch || !Updates.createdAt) return `${version} · versao do APK`;
  return `${version} · atualizacao de ${Updates.createdAt.toLocaleDateString("pt-BR")}`;
}
