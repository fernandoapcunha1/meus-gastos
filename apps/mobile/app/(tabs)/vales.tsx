import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Screen } from "../../src/components/Screen";
import { Card, Divider, IconBubble, SectionHeader, TransactionRow, type IconName } from "../../src/components/ui";
import { benefits, useVales, type BenefitId } from "../../src/data/vales";
import { dayLabel, money } from "../../src/format";
import { colors, radius, spacing } from "../../src/theme";

export default function Vales() {
  const router = useRouter();
  const vales = useVales();

  const open = (benefitId: BenefitId, kind: "credit" | "expense") =>
    router.push({ pathname: "/novo-vale", params: { benefitId, kind } });

  const confirmRemove = (id: string, description: string) =>
    Alert.alert("Apagar lancamento?", description, [
      { text: "Cancelar", style: "cancel" },
      { text: "Apagar", style: "destructive", onPress: () => vales.remove(id) },
    ]);

  return (
    <Screen title="Vales">
      {benefits.map((b) => (
        <Card key={b.id} style={styles.benefit}>
          <View style={styles.benefitTop}>
            <IconBubble name={b.icon as IconName} color={b.color} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={styles.benefitName}>{b.name}</Text>
              <Text style={styles.benefitHint}>Gasto no mes: {money(vales.spentThisMonth(b.id))}</Text>
            </View>
          </View>
          <Text style={styles.balanceLabel}>Saldo</Text>
          <Text style={[styles.balance, { color: b.color }]}>{money(vales.balance(b.id))}</Text>
          <View style={styles.actions}>
            <ActionButton icon="remove-circle-outline" label="Gastei" color={b.color} filled onPress={() => open(b.id, "expense")} />
            <ActionButton icon="add-circle-outline" label="Recebi" color={b.color} onPress={() => open(b.id, "credit")} />
          </View>
        </Card>
      ))}

      <SectionHeader title="Lancamentos" />
      <Text style={styles.tip}>Segure um lancamento para apagar.</Text>
      <Card style={{ paddingVertical: spacing.xs }}>
        {vales.entries.length === 0 ? (
          <Text style={styles.empty}>Nenhum lancamento ainda.</Text>
        ) : (
          vales.entries.map((e, i) => {
            const b = benefits.find((x) => x.id === e.benefitId)!;
            return (
              <View key={e.id}>
                {i > 0 ? <Divider /> : null}
                <TransactionRow
                  icon={(e.kind === "credit" ? "arrow-down-circle-outline" : b.icon) as IconName}
                  iconColor={b.color}
                  title={e.description}
                  subtitle={`${b.name.replace("Alelo ", "")} · ${dayLabel(e.date)}`}
                  amount={e.kind === "credit" ? e.amount : -e.amount}
                  onLongPress={() => confirmRemove(e.id, e.description)}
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
  empty: { textAlign: "center", color: colors.textMuted, paddingVertical: spacing.xl },
});
