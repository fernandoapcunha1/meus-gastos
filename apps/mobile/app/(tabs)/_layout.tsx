import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import type { IconName } from "../../src/components/ui";
import { colors } from "../../src/theme";

const tabs: { name: string; title: string; icon: IconName; iconActive: IconName }[] = [
  { name: "index", title: "Inicio", icon: "home-outline", iconActive: "home" },
  { name: "transacoes", title: "Transacoes", icon: "list-outline", iconActive: "list" },
  { name: "cartoes", title: "Cartoes", icon: "card-outline", iconActive: "card" },
  { name: "vales", title: "Vales", icon: "ticket-outline", iconActive: "ticket" },
];

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      {tabs.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color, focused, size }) => (
              <Ionicons name={focused ? t.iconActive : t.icon} color={color as string} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
