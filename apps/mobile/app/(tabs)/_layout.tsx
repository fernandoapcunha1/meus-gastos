import Ionicons from "@expo/vector-icons/Ionicons";
import { Redirect, Tabs } from "expo-router";
import { useAccounts } from "../../src/api/hooks";
import { useSettings } from "../../src/api/settings";
import { useData } from "../../src/data/store";
import { Loading } from "../../src/components/states";
import type { IconName } from "../../src/components/ui";
import { useColors } from "../../src/theme";

const tabs: { name: string; title: string; icon: IconName; iconActive: IconName }[] = [
  { name: "index", title: "Inicio", icon: "home-outline", iconActive: "home" },
  { name: "transacoes", title: "Transacoes", icon: "list-outline", iconActive: "list" },
  { name: "relatorios", title: "Relatórios", icon: "pie-chart-outline", iconActive: "pie-chart" },
  { name: "cartoes", title: "Cartoes", icon: "card-outline", iconActive: "card" },
  { name: "contas", title: "Contas", icon: "wallet-outline", iconActive: "wallet" },
  { name: "metas", title: "Metas", icon: "flag-outline", iconActive: "flag" },
];

export default function TabsLayout() {
  const colors = useColors();
  const { loading, settings } = useSettings();
  const { withoutBank } = useData();
  const accounts = useAccounts();
  if (loading) return <Loading />;
  // Primeiro uso (ou configuracao apagada): boas-vindas, a nao ser que a pessoa
  // ja tenha escolhido usar so com lancamentos manuais.
  if (!settings && !withoutBank) return <Redirect href="/boas-vindas" />;
  // Cartao de credito ou conta conectada (cartao de debito). So lancamentos manuais: a aba some.
  const hasCards =
    accounts.data?.some((a) => a.kind === "CREDIT" || (a.kind === "BANK" && a.source === "pluggy")) ?? true;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      {tabs.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            href: t.name === "cartoes" && !hasCards ? null : undefined,
            tabBarIcon: ({ color, focused, size }) => (
              <Ionicons name={focused ? t.iconActive : t.icon} color={color as string} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
