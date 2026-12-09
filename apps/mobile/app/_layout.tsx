import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ValesProvider } from "../src/data/vales";
import { colors } from "../src/theme";

export default function RootLayout() {
  return (
    <ValesProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="novo-vale"
          options={{ presentation: "modal", title: "Novo lancamento" }}
        />
      </Stack>
    </ValesProvider>
  );
}
