import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Screen } from "../../src/components/Screen";
import { Card, Divider, SectionHeader, TransactionRow, type IconName } from "../../src/components/ui";
import { accounts, categoryIcon, institutionColor, transactions } from "../../src/data/mock";
import { dayLabel, money } from "../../src/format";
import { colors, radius, spacing } from "../../src/theme";

export default function Cartoes() {
  const cards = accounts.filter((a) => a.kind === "CREDIT");
  const [selectedId, setSelectedId] = useState(cards[0]?.id);
  const card = cards.find((c) => c.id === selectedId) ?? cards[0];
  const txs = transactions.filter((t) => t.accountId === card.id);
  const installments = txs.filter((t) => t.installment);
  const used = card.limit ? Math.min(card.balance / card.limit, 1) : 0;

  return (
    <Screen title="Cartoes">
      <View style={styles.selector}>
        {cards.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => setSelectedId(c.id)}
            style={[
              styles.cardVisual,
              { backgroundColor: institutionColor[c.institution] },
              c.id !== card.id && styles.cardInactive,
            ]}
          >
            <Text style={styles.cardBrand}>{c.institution === "nubank" ? "Nubank" : "Bradesco"}</Text>
            <Text style={styles.cardName} numberOfLines={1}>{c.name}</Text>
            <Text style={styles.cardLabel}>Fatura atual</Text>
            <Text style={styles.cardValue}>{money(c.balance)}</Text>
          </Pressable>
        ))}
      </View>

      <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
        <View style={styles.rowBetween}>
          <Text style={styles.label}>Limite usado</Text>
          <Text style={styles.value}>{Math.round(used * 100)}%</Text>
        </View>
        <View style={styles.barTrack}>
          <View style={[styles.barFill, { width: `${used * 100}%`, backgroundColor: institutionColor[card.institution] }]} />
        </View>
        <View style={styles.rowBetween}>
          <Text style={styles.hint}>Disponivel {money((card.limit ?? 0) - card.balance)}</Text>
          <Text style={styles.hint}>Limite {money(card.limit ?? 0)}</Text>
        </View>
        <Divider />
        <View style={styles.rowBetween}>
          <Text style={styles.label}>Vencimento</Text>
          <Text style={styles.value}>dia {card.dueDay}</Text>
        </View>
      </Card>

      {installments.length > 0 ? (
        <>
          <SectionHeader title="Parcelamentos" />
          <Card style={{ paddingVertical: spacing.xs }}>
            {installments.map((t, i) => (
              <View key={t.id}>
                {i > 0 ? <Divider /> : null}
                <TransactionRow
                  icon="layers-outline"
                  iconColor={institutionColor[card.institution]}
                  title={t.description}
                  subtitle={`Parcela ${t.installment!.number} de ${t.installment!.total} · faltam ${t.installment!.total - t.installment!.number}`}
                  amount={t.amount}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <SectionHeader title="Lancamentos da fatura" />
      <Card style={{ paddingVertical: spacing.xs }}>
        {txs.map((t, i) => (
          <View key={t.id}>
            {i > 0 ? <Divider /> : null}
            <TransactionRow
              icon={(categoryIcon[t.category ?? ""] ?? "pricetag-outline") as IconName}
              iconColor={institutionColor[card.institution]}
              title={t.description}
              subtitle={dayLabel(t.date)}
              amount={t.amount}
              badge={t.status === "PENDING" ? "pendente" : undefined}
            />
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  selector: { flexDirection: "row", gap: spacing.md, marginTop: spacing.md },
  cardVisual: { flex: 1, borderRadius: radius.lg, padding: spacing.lg, minHeight: 150, justifyContent: "flex-end", gap: 2 },
  cardInactive: { opacity: 0.45 },
  cardBrand: { position: "absolute", top: spacing.lg, left: spacing.lg, color: "#fff", fontWeight: "800", fontSize: 15 },
  cardName: { color: "#ffffffcc", fontSize: 12 },
  cardLabel: { color: "#ffffffb3", fontSize: 11, marginTop: spacing.sm },
  cardValue: { color: "#fff", fontSize: 20, fontWeight: "700" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  label: { fontSize: 14, color: colors.textMuted },
  value: { fontSize: 15, fontWeight: "700", color: colors.text },
  hint: { fontSize: 12, color: colors.textSubtle },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4 },
});
