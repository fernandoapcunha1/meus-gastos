import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationTheme, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMemo, useState } from "react";
import { SettingsProvider } from "../src/api/settings";
import { DataProvider } from "../src/data/store";
import { PrivacyProvider } from "../src/privacy";
import { LockGate } from "../src/security/LockScreen";
import { LockProvider } from "../src/security/lock";
import { ThemeProvider, useColors } from "../src/theme";
import { useAutoUpdate } from "../src/updates";

function AutoUpdate() {
  useAutoUpdate();
  return null;
}

/** Pilha de telas com as cores do tema (cabecalho, fundo e barra de status). */
function ThemedStack() {
  const colors = useColors();
  // Tema da navegacao: fundo das abas e das transicoes, cabecalhos (sem isso piscam em branco).
  const base = colors.scheme === "dark" ? DarkTheme : DefaultTheme;
  const navTheme = useMemo(
    () => ({
      ...base,
      colors: {
        ...base.colors,
        primary: colors.accent,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.border,
      },
    }),
    [base, colors],
  );
  return (
    <NavigationTheme value={navTheme}>
      <StatusBar style={colors.scheme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: colors.background },
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { color: colors.text },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="novo-lancamento" options={{ presentation: "modal", title: "Novo lancamento" }} />
        <Stack.Screen name="nova-conta" options={{ presentation: "modal", title: "Nova conta" }} />
        <Stack.Screen name="importar-extrato" options={{ presentation: "modal", title: "Importar extrato" }} />
        <Stack.Screen name="boas-vindas" options={{ headerShown: false }} />
        <Stack.Screen name="config" options={{ title: "Configuracoes" }} />
        <Stack.Screen name="scan" options={{ title: "Escanear QR do PC" }} />
        <Stack.Screen name="importar" options={{ presentation: "modal", title: "Importar dados" }} />
        <Stack.Screen name="transacao/[id]" options={{ title: "Transacao" }} />
        <Stack.Screen name="categoria/[group]" options={{ title: "Categoria" }} />
        <Stack.Screen name="meta" options={{ presentation: "modal", title: "Meta de economia" }} />
      </Stack>
    </NavigationTheme>
  );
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
        <ThemeProvider>
        <ThemedStack />
        <LockGate />
        <AutoUpdate />
        </ThemeProvider>
      </PrivacyProvider>
      </LockProvider>
      </DataProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}
