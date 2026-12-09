import Ionicons from "@expo/vector-icons/Ionicons";
import type { Transaction } from "@meus-gastos/shared";
import { useRouter } from "expo-router";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useAccounts, useDeleteManual, useTransactions } from "../../src/api/hooks";
import { Screen } from "../../src/components/Screen";
import { ErrorState, Loading } from "../../src/components/states";
import { Card, Divider, IconBubble, SectionHeader, TransactionRow, type IconName } from "../../src/components/ui";
import { dayLabel } from "../../src/format";
import { useMoney } from "../../src/privacy";
import { accountColor, accountLabel, VALE_IDS } from "../../src/present";
import { colors, radius, spacing } from "../../src/theme";

const ICONS: Record<string, IconName> = {
  [VALE_IDS.refeicao]: "restaurant-outline",
  [VALE_IDS.alimentacao]: "cart-outline",
};

function spentThisMonth(txs: Transaction[]): number {
  const month = new Date().toISOString().slice(0, 7);
  return txs.filter((t) => t.amount < 0 && t.date.startsWith(month)).reduce((s, t) => s - t.amount, 0);
}

export default function Vales() {
  const money = useMoney();
  const router = useRouter();
  const accounts = useAccounts();
  const refeicao = useTransactions({ accountId: VALE_IDS.refeicao, limit: 200 });
  const alimentacao = useTransactions({ accountId: VALE_IDS.alimentacao, limit: 200 });
  const remove = useDeleteManual();

  const refresh = () => [accounts, refeicao, alimentacao].forEach((q) => void q.refetch());
  const error = accounts.error ?? refeicao.error ?? alimentacao.error;
  if (error) return <Screen title="Vales"><ErrorState error={error} onRetry={refresh} /></Screen>;
  if (!accounts.data || !refeicao.data || !alimentacao.data) return <Screen title="Vales"><Loading /></Screen>;

  const vales = accounts.data.filter((a) => a.kind === "BENEFIT");
  const byVale: Record<string, Transaction[]> = {
    [VALE_IDS.refeicao]: refeicao.data,
    [VALE_IDS.alimentacao]: alimentacao.data,
  };
  const entries = [...refeicao.data, ...alimentacao.data].sort((a, b) => b.date.localeCompare(a.date));
  const accountById = Object.fromEntries(vales.map((a) => [a.id, a]));

  const open = (accountId: string, kind: "credit" | "expense") =>
    router.push({ pathname: "/novo-vale", params: { accountId, kind } });

  const confirmRemove = (t: Transaction) =>
    Alert.alert("Apagar lancamento?", `${t.description} · ${money(t.amount)}`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Apagar",
        style: "destructive",
        onPress: () => remove.mutate(t.id, { onError: (e) => Alert.alert("Nao apagou", e.message) }),
      },
    ]);

  return (
    <Screen title="Vales" refreshing={accounts.isRefetching} onRefresh={refresh}>
      {vales.map((v) => {
        const color = accountColor(v);
        return (
          <Card key={v.id} style={styles.benefit}>
            <View style={styles.benefitTop}>
              <IconBubble name={ICONS[v.id] ?? "ticket-outline"} color={color} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.benefitName}>{v.name}</Text>
                <Text style={styles.benefitHint}>Gasto no mes: {money(spentThisMonth(byVale[v.id] ?? []))}</Text>
              </View>
            </View>
            <Text style={styles.balanceLabel}>Saldo</Text>
            <Text style={[styles.balance, { color }]}>{money(v.balance)}</Text>
            <View style={styles.actions}>
              <ActionButton icon="remove-circle-outline" label="Gastei" color={color} filled onPress={() => open(v.id, "expense")} />
              <ActionButton icon="add-circle-outline" label="Recebi" color={color} onPress={() => open(v.id, "credit")} />
            </View>
          </Card>
        );
      })}

      <SectionHeader title="Lancamentos" />
      <Text style={styles.tip}>Segure um lancamento para apagar.</Text>
      <Card style={{ paddingVertical: spacing.xs }}>
        {entries.length === 0 ? (
          <Text style={styles.empty}>Nenhum lancamento ainda. Comece pelo "Recebi" com o valor do beneficio.</Text>
        ) : (
          entries.map((t, i) => {
            const acc = accountById[t.accountId];
            return (
              <View key={t.id}>
                {i > 0 ? <Divider /> : null}
                <TransactionRow
                  icon={t.amount > 0 ? "arrow-down-circle-outline" : ICONS[t.accountId] ?? "ticket-outline"}
                  iconColor={accountColor(acc)}
                  title={t.description}
                  subtitle={`${accountLabel(acc)} · ${dayLabel(t.date)}`}
                  amount={t.amount}
                  onLongPress={() => confirmRemove(t)}
                />
              </View>
            );
          })
        )}
      </Card>
    </Screen>
  );
}

function ActionButton({ icon, label, color, filled, onPress }: {
  icon: IconName; label: string; color: string; filled?: boolean; onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        filled ? { backgroundColor: color } : { borderColor: color, borderWidth: 1.5 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons name={icon} size={20} color={filled ? "#fff" : color} />
      <Text style={[styles.actionText, { color: filled ? "#fff" : color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  benefit: { marginTop: spacing.md },
  benefitTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  benefitName: { fontSize: 16, fontWeight: "700", color: colors.text },
  benefitHint: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  balanceLabel: { fontSize: 13, color: colors.textMuted, marginTop: spacing.lg },
  balance: { fontSize: 30, fontWeight: "700" },
  actions: { flexDirection: "row", gap: spacing.md, marginTop: spacing.lg },
  action: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: spacing.sm, paddingVertical: 12, borderRadius: radius.md,
  },
  actionText: { fontSize: 15, fontWeight: "700" },
  tip: { fontSize: 12, color: colors.textSubtle, marginBottom: spacing.sm, marginTop: -4 },
  empty: { textAlign: "center", color: colors.textMuted, padding: spacing.xl },
});
