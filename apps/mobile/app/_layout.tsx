import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { SettingsProvider } from "../src/api/settings";
import { PrivacyProvider } from "../src/privacy";
import { LockGate } from "../src/security/LockScreen";
import { LockProvider } from "../src/security/lock";
import { colors } from "../src/theme";

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1 } } }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
      <LockProvider>
      <PrivacyProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="novo-vale" options={{ presentation: "modal", title: "Novo lancamento" }} />
          <Stack.Screen name="config" options={{ title: "Configuracoes" }} />
          <Stack.Screen name="scan" options={{ title: "Escanear QR do PC" }} />
          <Stack.Screen name="transacao/[id]" options={{ title: "Transacao" }} />
          <Stack.Screen name="meta" options={{ presentation: "modal", title: "Meta de economia" }} />
        </Stack>
        <LockGate />
      </PrivacyProvider>
      </LockProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}
