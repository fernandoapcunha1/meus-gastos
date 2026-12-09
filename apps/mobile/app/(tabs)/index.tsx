import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAccounts, useCards, useInvestments, useSummary, useTransactions, useRefresh } from "../../src/api/hooks";
import { Screen } from "../../src/components/Screen";
import { ErrorState, Loading } from "../../src/components/states";
import { DonutChart, toSlices } from "../../src/components/DonutChart";
import { Card, Divider, IconBubble, SectionHeader, TransactionRow } from "../../src/components/ui";
import { dayLabel, fullDate, monthLabel, rateLabel } from "../../src/format";
import { useMoney } from "../../src/privacy";
import { accountColor, accountLabel, groupIcon, groupLabel, institutionColor } from "../../src/present";
import { colors, font, radius, spacing } from "../../src/theme";

export default function Inicio() {
  const money = useMoney();
  const router = useRouter();
  const summary = useSummary();
  const accounts = useAccounts();
  const investments = useInvestments();
  const recent = useTransactions({ limit: 6 });
  const cardSummaries = useCards();

  const queries = [summary, accounts, investments, recent, cardSummaries];
  const { refreshing, refresh } = useRefresh();
  const settingsButton = (
    <View style={styles.headerButtons}>
      <Pressable onPress={() => router.push("/novo-lancamento")} hitSlop={10}>
        <Ionicons name="add-circle-outline" size={28} color={colors.primary} />
      </Pressable>
      <Pressable onPress={() => router.push("/config")} hitSlop={10}>
        <Ionicons name="settings-outline" size={24} color={colors.textMuted} />
      </Pressable>
    </View>
  );

  const failed = queries.find((q) => q.error);
  if (failed) {
    return (
      <Screen title="Minhas Finanças" right={settingsButton}>
        <ErrorState error={failed.error} onRetry={refresh} />
      </Screen>
    );
  }
  if (!summary.data || !accounts.data || !investments.data || !recent.data || !cardSummaries.data) {
    return (
      <Screen title="Minhas Finanças" right={settingsButton}>
        <Loading />
      </Screen>
    );
  }

  const s = summary.data;
  const cards = accounts.data.filter((a) => a.kind === "CREDIT");
  // Contas lancadas a mao (vales e contas criadas pelo usuario).
  const manual = accounts.data.filter((a) => a.source === "manual");
  const accountById = Object.fromEntries(accounts.data.map((a) => [a.id, a]));
  const billByCard = Object.fromEntries(cardSummaries.data.map((c) => [c.accountId, c]));
  const topGroups = s.byGroup.slice(0, 6);
  const maxGroup = topGroups[0]?.total ?? 1;
  const goalPct = s.goal > 0 ? Math.min(Math.max(s.saved / s.goal, 0), 1) : 0;

  return (
    <Screen
      title="Minhas Finanças"
      subtitle={monthLabel(new Date())}
      right={settingsButton}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <Card style={styles.hero}>
        <Text style={styles.heroLabel}>{s.invested > 0 ? "Total investido" : "Saldo em conta"}</Text>
        <Text style={styles.heroValue}>{money(s.invested > 0 ? s.invested : s.bankBalance)}</Text>
        {s.invested > 0 ? (
        <View style={styles.heroStats}>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatLabel}>Em conta</Text>
            <Text style={styles.heroStatValue}>{money(s.bankBalance)}</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroStat}>
            <Text style={styles.heroStatLabel}>Patrimonio</Text>
            <Text style={styles.heroStatValue}>{money(s.invested + s.bankBalance)}</Text>
          </View>
        </View>
        ) : null}
      </Card>

      <View style={[styles.grid, { marginTop: spacing.md }]}>
        <Card style={styles.gridItem}>
          <Text style={font.caption}>Entradas no mes</Text>
          <Text style={[styles.gridValue, { color: colors.income }]}>{money(s.income)}</Text>
        </Card>
        <Card style={styles.gridItem}>
          <Text style={font.caption}>Gastos no mes</Text>
          <Text style={[styles.gridValue, { color: colors.expense }]}>{money(s.expenses)}</Text>
        </Card>
      </View>

      <Pressable onPress={() => router.push("/metas")}>
        <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
          <View style={styles.goalTop}>
            <Text style={font.caption}>Guardado no mes</Text>
            <Text style={font.caption}>meta {money(s.goal)}</Text>
          </View>
          <Text style={[styles.gridValue, { color: s.saved >= s.goal ? colors.income : s.saved < 0 ? colors.expense : colors.text }]}>
            {money(s.saved)}
          </Text>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${goalPct * 100}%`, backgroundColor: s.saved >= s.goal ? colors.income : colors.accent }]} />
          </View>
          <Text style={styles.gridHint}>
            {s.saved >= s.goal ? "Meta batida!" : `Faltam ${money(s.goal - s.saved)} para a meta`}
          </Text>
        </Card>
      </Pressable>

      {investments.data.length > 0 ? (
        <>
          <SectionHeader title="Investimentos" />
          <Card style={{ paddingVertical: spacing.xs }}>
            {investments.data.map((inv, i) => (
              <View key={inv.id}>
                {i > 0 ? <Divider /> : null}
                <View style={styles.invRow}>
                  <IconBubble name="trending-up-outline" color={institutionColor(inv.institution)} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={font.body} numberOfLines={1}>{inv.name}</Text>
                    <Text style={font.caption} numberOfLines={1}>
                      {[inv.institution, rateLabel(inv.rate, inv.rateType), inv.dueDate ? `vence ${fullDate(inv.dueDate)}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </View>
                  <Text style={styles.invValue}>{money(inv.balance)}</Text>
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {cards.length > 0 ? (
      <>
      <SectionHeader title="Cartoes" action="Ver faturas" onAction={() => router.push("/cartoes")} />
      <View style={styles.grid}>
        {cards.map((c) => (
          <Card key={c.id} style={styles.gridItem}>
            <View style={[styles.dot, { backgroundColor: accountColor(c) }]} />
            <Text style={font.caption} numberOfLines={1}>{c.institution} · {accountLabel(c)}</Text>
            <Text style={styles.gridValue}>{money(billByCard[c.id]?.openBill ?? 0)}</Text>
            <Text style={styles.gridHint}>fatura aberta</Text>
          </Card>
        ))}
      </View>
      </>
      ) : null}

      <SectionHeader title="Contas manuais" action="Lancar" onAction={() => router.push("/contas")} />
      {manual.length === 0 ? (
        <Pressable onPress={() => router.push("/nova-conta")}>
          <Card>
            <Text style={font.caption}>Nenhuma conta manual. Toque para criar uma (ex.: Carteira) e lancar a mao.</Text>
          </Card>
        </Pressable>
      ) : (
        <View style={[styles.grid, styles.wrap]}>
          {manual.map((v) => (
            <Card key={v.id} style={styles.wrapItem}>
              <View style={[styles.dot, { backgroundColor: accountColor(v) }]} />
              <Text style={font.caption} numberOfLines={1}>{accountLabel(v)}</Text>
              <Text style={styles.gridValue}>{money(v.balance)}</Text>
              <Text style={styles.gridHint}>saldo</Text>
            </Card>
          ))}
        </View>
      )}

      {topGroups.length > 0 ? (
        <>
          <SectionHeader title="Para onde foi o dinheiro" />
          <Card>
            {topGroups.map((g, i) => (
              <View key={g.group} style={[styles.catRow, i > 0 && { marginTop: spacing.md }]}>
                <IconBubble name={groupIcon(g.group)} color={colors.accent} size={34} />
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={styles.catTop}>
                    <Text style={font.body}>{groupLabel(g.group)}</Text>
                    <Text style={styles.catValue}>{money(g.total)}</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${(g.total / maxGroup) * 100}%` }]} />
                  </View>
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {s.byGroup.length > 0 ? (
        <>
          <SectionHeader title="De onde vem cada gasto" />
          <Card>
            <DonutChart
              format={money}
              slices={toSlices(s.byGroup.map((g) => ({ key: g.group, label: groupLabel(g.group), value: g.total })))}
            />
          </Card>
        </>
      ) : null}

      <SectionHeader title="Ultimas transacoes" action="Ver todas" onAction={() => router.push("/transacoes")} />
      <Card style={{ paddingVertical: spacing.xs }}>
        {recent.data.length === 0 ? (
          <Text style={[font.caption, { textAlign: "center", padding: spacing.xl }]}>
            Nenhuma transacao ainda. Toque no + para lancar.
          </Text>
        ) : null}
        {recent.data.map((t, i) => {
          const acc = accountById[t.accountId];
          return (
            <View key={t.id}>
              {i > 0 ? <Divider /> : null}
              <TransactionRow
                icon={groupIcon(t.group)}
                iconColor={accountColor(acc)}
                title={t.description}
                subtitle={`${accountLabel(acc)} · ${dayLabel(t.date)}`}
                onPress={() => router.push(`/transacao/${encodeURIComponent(t.id)}`)}
                amount={t.amount}
                badge={t.status === "PENDING" && !t.internal ? "pendente" : undefined}
                internal={t.internal}
              />
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primary, borderColor: colors.primary, marginTop: spacing.md, padding: spacing.xl },
  heroLabel: { color: "#ffffffcc", fontSize: 14, fontWeight: "600" },
  heroValue: { color: "#fff", fontSize: 34, fontWeight: "700", marginTop: spacing.xs },
  heroStats: { flexDirection: "row", marginTop: spacing.lg, backgroundColor: "#ffffff1a", borderRadius: radius.md, padding: spacing.md },
  heroStat: { flex: 1, gap: 2 },
  heroStatLabel: { color: "#ffffffb3", fontSize: 12 },
  heroStatValue: { color: "#fff", fontSize: 16, fontWeight: "700" },
  heroDivider: { width: 1, backgroundColor: "#ffffff33", marginHorizontal: spacing.md },
  grid: { flexDirection: "row", gap: spacing.md },
  wrap: { flexWrap: "wrap" },
  wrapItem: { width: "47.5%", gap: 4 },
  headerButtons: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  gridItem: { flex: 1, gap: 4 },
  dot: { width: 10, height: 10, borderRadius: 5, marginBottom: 4 },
  gridValue: { fontSize: 18, fontWeight: "700", color: colors.text },
  gridHint: { fontSize: 12, color: colors.textSubtle },
  invRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md },
  invValue: { fontSize: 15, fontWeight: "700", color: colors.text },
  goalTop: { flexDirection: "row", justifyContent: "space-between" },
  catRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  catTop: { flexDirection: "row", justifyContent: "space-between" },
  catValue: { fontSize: 14, fontWeight: "600", color: colors.text },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
});
