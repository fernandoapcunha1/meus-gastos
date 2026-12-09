import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { SettingsProvider } from "../src/api/settings";
import { DataProvider } from "../src/data/store";
import { PrivacyProvider } from "../src/privacy";
import { LockGate } from "../src/security/LockScreen";
import { LockProvider } from "../src/security/lock";
import { colors } from "../src/theme";
import { useAutoUpdate } from "../src/updates";

function AutoUpdate() {
  useAutoUpdate();
  return null;
}

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1 } } }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
      <DataProvider>
      <LockProvider>
      <PrivacyProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="novo-lancamento" options={{ presentation: "modal", title: "Novo lancamento" }} />
          <Stack.Screen name="nova-conta" options={{ presentation: "modal", title: "Nova conta" }} />
          <Stack.Screen name="importar-extrato" options={{ presentation: "modal", title: "Importar extrato" }} />
          <Stack.Screen name="boas-vindas" options={{ headerShown: false }} />
          <Stack.Screen name="config" options={{ title: "Configuracoes" }} />
          <Stack.Screen name="scan" options={{ title: "Escanear QR do PC" }} />
          <Stack.Screen name="importar" options={{ presentation: "modal", title: "Importar dados" }} />
          <Stack.Screen name="transacao/[id]" options={{ title: "Transacao" }} />
          <Stack.Screen name="meta" options={{ presentation: "modal", title: "Meta de economia" }} />
        </Stack>
        <LockGate />
        <AutoUpdate />
      </PrivacyProvider>
      </LockProvider>
      </DataProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}
