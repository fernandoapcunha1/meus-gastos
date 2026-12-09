import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { currentMonth, useAccounts, useCards, useInvestments, useSummary, useTransactions, useRefresh } from "../../src/api/hooks";
import { Screen } from "../../src/components/Screen";
import { ErrorState, Loading } from "../../src/components/states";
import { Donut, toSlices } from "../../src/components/charts";
import { Card, Divider, IconBubble, SectionHeader, TransactionRow } from "../../src/components/ui";
import { dayLabel, fullDate, monthKeyLabel, rateLabel } from "../../src/format";
import { useMoney } from "../../src/privacy";
import { accountColor, accountLabel, groupColor, groupIcon, groupLabel, institutionColor } from "../../src/present";
import { makeStyles, radius, readableOn, spacing, useColors, useFont } from "../../src/theme";

export default function Inicio() {
  const colors = useColors();
  const styles = useStyles();
  const font = useFont();
  const money = useMoney();
  const router = useRouter();
  const thisMonth = currentMonth();
  const [month, setMonth] = useState(thisMonth);
  const isCurrent = month === thisMonth;
  const summary = useSummary(month);
  const accounts = useAccounts();
  const investments = useInvestments();
  // Mes atual: ultimas transacoes; mes passado: as ultimas daquele mes.
  const recent = useTransactions(isCurrent ? { limit: 6 } : { from: `${month}-01`, to: monthEnd(month), limit: 6 });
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

      <View style={styles.monthNav}>
        <Pressable onPress={() => setMonth(shiftMonth(month, -1))} hitSlop={12} style={styles.monthArrow}>
          <Ionicons name="chevron-back" size={22} color={colors.primary} />
        </Pressable>
        <Pressable onPress={() => setMonth(thisMonth)} disabled={isCurrent}>
          <Text style={styles.monthText}>{monthKeyLabel(month)}</Text>
          {!isCurrent ? <Text style={styles.monthHint}>toque para voltar ao mes atual</Text> : null}
        </Pressable>
        <Pressable
          onPress={() => setMonth(shiftMonth(month, 1))}
          disabled={isCurrent}
          hitSlop={12}
          style={[styles.monthArrow, isCurrent && { opacity: 0.25 }]}
        >
          <Ionicons name="chevron-forward" size={22} color={colors.primary} />
        </Pressable>
      </View>

      <View style={styles.grid}>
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
              <Pressable
                key={g.group}
                onPress={() => router.push(`/categoria/${g.group}?month=${month}`)}
                style={({ pressed }) => [styles.catRow, i > 0 && { marginTop: spacing.md }, pressed && { opacity: 0.6 }]}
              >
                <IconBubble name={groupIcon(g.group)} color={groupColor(g.group)} size={34} />
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={styles.catTop}>
                    <Text style={font.body}>{groupLabel(g.group)}</Text>
                    <Text style={styles.catValue}>{money(g.total)}</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${(g.total / maxGroup) * 100}%`, backgroundColor: readableOn(groupColor(g.group), colors) }]} />
                  </View>
                </View>
              </Pressable>
            ))}
          </Card>
        </>
      ) : null}

      {s.byGroup.length > 0 ? (
        <>
          <SectionHeader title="De onde vem cada gasto" />
          <Card>
            <Donut
              centerLabel="Gastos"
              slices={toSlices(s.byGroup.map((g) => ({ key: g.group, label: groupLabel(g.group), value: g.total, color: groupColor(g.group) })))}
              onSelect={(g) => router.push(`/categoria/${g}?month=${month}`)}
            />
          </Card>
        </>
      ) : null}

      <SectionHeader
        title={isCurrent ? "Ultimas transacoes" : `Ultimas de ${monthKeyLabel(month).toLowerCase()}`}
        action="Ver todas"
        onAction={() => router.push("/transacoes")}
      />
      <Card style={{ paddingVertical: spacing.xs }}>
        {recent.data.length === 0 ? (
          <Text style={[font.caption, { textAlign: "center", padding: spacing.xl }]}>
            {isCurrent ? "Nenhuma transacao ainda. Toque no + para lancar." : "Nenhuma transacao neste mes."}
          </Text>
        ) : null}
        {recent.data.map((t, i) => {
          const acc = accountById[t.accountId];
          return (
            <View key={t.id}>
              {i > 0 ? <Divider /> : null}
              <TransactionRow
                icon={groupIcon(t.group)}
                iconColor={groupColor(t.group)}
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

/** "2026-12" + 1 -> "2027-01". */
function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Ultimo dia do mes: "2026-02" -> "2026-02-28". */
function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
}

const useStyles = makeStyles((colors, font) => ({
  monthNav: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    marginTop: spacing.lg, marginBottom: spacing.sm,
  },
  monthArrow: { padding: spacing.xs },
  monthText: { fontSize: 17, fontWeight: "700", color: colors.text, textAlign: "center" },
  monthHint: { fontSize: 11, color: colors.textSubtle, textAlign: "center" },
  hero: { backgroundColor: colors.primarySolid, borderColor: colors.primarySolid, marginTop: spacing.md, padding: spacing.xl },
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
}));
