import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAccounts, useCards, useTransactions } from "../../src/api/hooks";
import { Screen } from "../../src/components/Screen";
import { ErrorState, Loading } from "../../src/components/states";
import { Card, Divider, SectionHeader, TransactionRow } from "../../src/components/ui";
import { dayLabel, fullDate, monthKeyLabel } from "../../src/format";
import { useMoney, usePrivacy } from "../../src/privacy";
import { accountColor, accountLabel, groupIcon } from "../../src/present";
import { colors, radius, spacing } from "../../src/theme";

const DAYS = 45;

export default function Cartoes() {
  const money = useMoney();
  const { hidden } = usePrivacy();
  const router = useRouter();
  const accounts = useAccounts();
  const summaries = useCards();
  const cards = (accounts.data ?? []).filter((a) => a.kind === "CREDIT");
  const [selectedId, setSelectedId] = useState<string>();
  const card = cards.find((c) => c.id === selectedId) ?? cards[0];
  const from = useMemo(() => new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10), []);
  const txs = useTransactions({ accountId: card?.id, from, limit: 1000 });

  const refresh = () => {
    void accounts.refetch();
    void summaries.refetch();
    void txs.refetch();
  };
  const error = accounts.error ?? summaries.error ?? txs.error;
  if (error) return <Screen title="Cartoes"><ErrorState error={error} onRetry={refresh} /></Screen>;
  if (!accounts.data || !summaries.data) return <Screen title="Cartoes"><Loading /></Screen>;
  const billOf = (id: string) => summaries.data.find((c) => c.accountId === id);
  if (!card) return <Screen title="Cartoes"><Text style={styles.hint}>Nenhum cartao encontrado.</Text></Screen>;

  const color = accountColor(card);
  const used = card.creditLimit != null && card.availableLimit != null ? card.creditLimit - card.availableLimit : undefined;
  const usedPct = used != null && card.creditLimit ? Math.min(Math.max(used / card.creditLimit, 0), 1) : 0;
  const list = txs.data ?? [];
  const bill = billOf(card.id);
  // Parcelas que caem na fatura aberta (as futuras aparecem em "Proximas faturas").
  const installments = list.filter((t) => t.installment && t.installment.total > 1 && !t.billId && !t.internal);
  const lastBillDue = bill?.lastBill ? new Date(bill.lastBill.dueDate) : undefined;
  const lastBillOpen = lastBillDue ? lastBillDue.getTime() >= Date.now() - 864e5 : false;

  return (
    <Screen title="Cartoes" refreshing={accounts.isRefetching || summaries.isRefetching || txs.isRefetching} onRefresh={refresh}>
      <View style={styles.selector}>
        {cards.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => setSelectedId(c.id)}
            style={[styles.cardVisual, { backgroundColor: accountColor(c) }, c.id !== card.id && styles.cardInactive]}
          >
            <Text style={styles.cardBrand}>{c.institution}</Text>
            <Text style={styles.cardName} numberOfLines={1}>{[accountLabel(c), c.brand].filter(Boolean).join(" · ")}</Text>
            <Text style={styles.cardLabel}>Fatura aberta</Text>
            <Text style={styles.cardValue}>{money(billOf(c.id)?.openBill ?? 0)}</Text>
          </Pressable>
        ))}
      </View>

      <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
        <View style={styles.rowBetween}>
          <Text style={styles.label}>Fatura aberta{bill?.openBillMonth ? ` (${monthKeyLabel(bill.openBillMonth)})` : ""}</Text>
          <Text style={styles.value}>{money(bill?.openBill ?? 0)}</Text>
        </View>
        {bill?.lastBill ? (
          <View style={styles.rowBetween}>
            <Text style={styles.label}>
              Ultima fatura fechada{"\n"}
              <Text style={styles.hint}>
                {lastBillOpen ? "vence" : "venceu"} {fullDate(bill.lastBill.dueDate)}
              </Text>
            </Text>
            <Text style={styles.value}>{money(bill.lastBill.total)}</Text>
          </View>
        ) : null}
        {card.creditLimit != null ? (
          <>
            <Divider />
            <View style={styles.rowBetween}>
              <Text style={styles.label}>Limite usado</Text>
              <Text style={styles.value}>{Math.round(usedPct * 100)}%</Text>
            </View>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${usedPct * 100}%`, backgroundColor: color }]} />
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.hint}>Disponivel {money(card.availableLimit ?? 0)}</Text>
              <Text style={styles.hint}>Limite {money(card.creditLimit)}</Text>
            </View>
            <Text style={styles.hint}>O limite usado inclui as parcelas futuras ja lancadas.</Text>
          </>
        ) : null}
      </Card>

      {bill && bill.upcoming.length > 0 ? (
        <>
          <SectionHeader title="Proximas faturas" />
          <Text style={styles.tip}>Parcelas ja lancadas que vao cair nos proximos meses.</Text>
          <Card style={{ gap: spacing.md }}>
            {bill.upcoming.map((u) => (
              <View key={u.month} style={styles.rowBetween}>
                <Text style={styles.label}>
                  {monthKeyLabel(u.month)} <Text style={styles.hint}>· {u.count} {u.count === 1 ? "parcela" : "parcelas"}</Text>
                </Text>
                <Text style={styles.value}>{money(u.total)}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {installments.length > 0 ? (
        <>
          <SectionHeader title="Parcelas na fatura aberta" />
          <Card style={{ paddingVertical: spacing.xs }}>
            {installments.map((t, i) => (
              <View key={t.id}>
                {i > 0 ? <Divider /> : null}
                <TransactionRow
                  icon="layers-outline"
                  iconColor={color}
                  title={t.description}
                  subtitle={`Parcela ${t.installment!.number} de ${t.installment!.total} · faltam ${t.installment!.total - t.installment!.number}`}
                  amount={t.amount}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <SectionHeader title={`Lancamentos (${DAYS} dias)`} />
      {!txs.data ? (
        <Loading />
      ) : (
        <Card style={{ paddingVertical: spacing.xs }}>
          {list.length === 0 ? <Text style={[styles.hint, { padding: spacing.lg }]}>Nenhum lancamento.</Text> : null}
          {list.map((t, i) => (
            <View key={t.id}>
              {i > 0 ? <Divider /> : null}
              <TransactionRow
                icon={groupIcon(t.group)}
                iconColor={color}
                title={t.description}
                subtitle={[dayLabel(t.date), t.originalCurrency ? `${t.originalCurrency} ${(hidden ? "••••" : Math.abs(t.originalAmount ?? 0).toFixed(2))}` : null].filter(Boolean).join(" · ")}
                amount={t.amount}
                badge={t.status === "PENDING" && !t.internal ? "pendente" : undefined}
                internal={t.internal}
                onPress={() => router.push(`/transacao/${encodeURIComponent(t.id)}`)}
              />
            </View>
          ))}
        </Card>
      )}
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
  tip: { fontSize: 12, color: colors.textSubtle, marginBottom: spacing.sm, marginTop: -4 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4 },
});
