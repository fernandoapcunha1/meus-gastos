import { addMonths, todayBR } from "@meus-gastos/core";
import type { Account } from "@meus-gastos/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useAccounts, useRefresh, useReport } from "../../src/api/hooks";
import { Donut, HBar, MonthBars, SpendCalendar, toSlices } from "../../src/components/charts";
import { fitFont } from "../../src/components/fit";
import { MonthSwitcher } from "../../src/components/MonthSwitcher";
import { Screen } from "../../src/components/Screen";
import { ErrorState, Loading } from "../../src/components/states";
import { Card, Chip, Divider, IconBubble, SectionHeader, TransactionRow } from "../../src/components/ui";
import { dayLabel, monthEnd, monthStart, percent } from "../../src/format";
import { useMoney } from "../../src/privacy";
import { accountLabel, groupColor, groupIcon, groupLabel } from "../../src/present";
import { makeStyles, radius, readableOn, spacing, useColors } from "../../src/theme";

type Period = "month" | "3" | "6" | "12" | "year";

const PERIODS: { key: Period; label: string }[] = [
  { key: "month", label: "Mês" },
  { key: "3", label: "3 meses" },
  { key: "6", label: "6 meses" },
  { key: "12", label: "12 meses" },
  { key: "year", label: "Este ano" },
];

export default function Relatorios() {
  const c = useColors();
  const s = useStyles();
  const money = useMoney();
  const router = useRouter();
  const today = todayBR();
  const thisMonth = today.slice(0, 7);
  const [period, setPeriod] = useState<Period>("month");
  const [month, setMonth] = useState(thisMonth);

  const end = period === "month" ? month : thisMonth;
  const startMonth =
    period === "month" ? month : period === "year" ? `${thisMonth.slice(0, 4)}-01` : addMonths(thisMonth, -(Number(period) - 1));
  const from = monthStart(startMonth);
  const to = monthEnd(end);
  const report = useReport(from, to);
  const accounts = useAccounts();
  const { refreshing, refresh } = useRefresh();

  const error = report.error ?? accounts.error;
  if (error) return <Screen title="Relatórios"><ErrorState error={error} onRetry={refresh} /></Screen>;
  if (!report.data || !accounts.data) return <Screen title="Relatórios"><Loading /></Screen>;
  const r = report.data;
  const accountById = Object.fromEntries(accounts.data.map((a) => [a.id, a])) as Record<string, Account>;
  // Media diaria: no periodo que inclui hoje, conta so os dias ate hoje.
  const daysSoFar = to > today ? Math.max(1, r.days - Math.round((Date.parse(to) - Date.parse(today)) / 86_400_000)) : r.days;
  const maxGroup = r.byGroup[0]?.total ?? 0;
  const slices = toSlices(r.byGroup.map((g) => ({ key: g.group, label: groupLabel(g.group), value: g.total, color: groupColor(g.group) })));
  const saved = r.income > 0 ? (r.income - r.expenses) / r.income : null;
  const openGroup = (group: string) => router.push(`/categoria/${group}?month=${end}`);

  return (
    <Screen title="Relatórios" subtitle="Entenda seu dinheiro" refreshing={refreshing} onRefresh={refresh}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
        {PERIODS.map((p) => (
          <Chip key={p.key} label={p.label} active={period === p.key} onPress={() => setPeriod(p.key)} />
        ))}
      </ScrollView>
      {period === "month" ? <MonthSwitcher month={month} current={thisMonth} onChange={setMonth} /> : null}

      <View style={s.grid}>
        <Stat label="Entradas" value={money(r.income)} color={c.income} />
        <Stat label="Gastos" value={money(r.expenses)} color={c.expense} />
        <Stat label="Resultado" value={money(r.income - r.expenses, { signed: true })} />
        <Stat label="Gasto médio por dia" value={money(r.expenses / daysSoFar)} />
      </View>
      {saved !== null ? (
        <Card style={s.savedCard}>
          <IconBubble name={saved >= 0 ? "leaf" : "warning"} color={saved >= 0 ? c.income : c.expense} size={40} />
          <Text style={s.savedText}>
            {saved >= 0
              ? `Você guardou ${percent(saved)} do que entrou neste período.`
              : `Você gastou ${percent(-saved)} a mais do que entrou neste período.`}
          </Text>
        </Card>
      ) : null}

      {r.expenses === 0 && r.income === 0 ? (
        <Card style={s.empty}>
          <IconBubble name="pie-chart" color={c.textSubtle} size={48} />
          <Text style={s.emptyTitle}>Sem lançamentos no período</Text>
          <Text style={s.caption}>Escolha outro período ou lance seus gastos para ver os gráficos.</Text>
        </Card>
      ) : null}

      {r.months.length > 1 && (r.income > 0 || r.expenses > 0) ? (
        <>
          <SectionHeader title="Mês a mês" />
          <Card>
            <MonthBars data={r.months} key={`${from}-${to}`} />
          </Card>
        </>
      ) : null}

      {period === "month" && r.expenses > 0 ? (
        <>
          <SectionHeader title="Calendário de gastos" />
          <Card>
            <SpendCalendar month={month} daily={r.daily} today={today} key={month} />
          </Card>
        </>
      ) : null}

      {slices.length > 0 ? (
        <>
          <SectionHeader title="Gastos por categoria" />
          <Card>
            <Donut slices={slices} centerLabel="Gastos" onSelect={openGroup} key={`${from}-${to}`} />
          </Card>

          <SectionHeader title="Ranking" />
          <Card style={{ gap: spacing.lg }}>
            {r.byGroup.map((g) => (
              <Pressable key={g.group} onPress={() => openGroup(g.group)} style={({ pressed }) => [s.rankRow, pressed && { opacity: 0.6 }]}>
                <IconBubble name={groupIcon(g.group)} color={groupColor(g.group)} size={36} />
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={s.rowBetween}>
                    <Text style={s.body} numberOfLines={1}>{groupLabel(g.group)}</Text>
                    <Text style={s.value}>{money(g.total)}</Text>
                  </View>
                  <HBar value={g.total} max={maxGroup} color={readableOn(groupColor(g.group), c)} />
                  <Text style={s.caption}>
                    {percent(g.total / r.expenses)} dos gastos · {g.count} {g.count === 1 ? "lançamento" : "lançamentos"}
                    {r.months.length > 1 ? ` · ${money(g.total / r.months.length)}/mês` : ""}
                  </Text>
                </View>
              </Pressable>
            ))}
          </Card>
        </>
      ) : null}

      {r.top.length > 0 ? (
        <>
          <SectionHeader title="Maiores gastos" />
          <Card style={{ paddingVertical: spacing.xs }}>
            {r.top.map((t, i) => (
              <View key={t.id}>
                {i > 0 ? <Divider /> : null}
                <TransactionRow
                  icon={groupIcon(t.group)}
                  iconColor={groupColor(t.group)}
                  title={t.description}
                  subtitle={`${accountLabel(accountById[t.accountId])} · ${dayLabel(t.date)}`}
                  amount={t.amount}
                  onPress={() => router.push(`/transacao/${encodeURIComponent(t.id)}`)}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

/** Cartao da grade 2x2. O valor encolhe para caber (R$ 100.000,00) sem invadir a linha de baixo. */
function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const s = useStyles();
  const [width, setWidth] = useState(140);
  return (
    <View style={s.stat} onLayout={(e) => setWidth(e.nativeEvent.layout.width - spacing.md * 2)}>
      <Text style={s.caption}>{label}</Text>
      <Text
        style={[s.statValue, { fontSize: fitFont(value, width, 18), lineHeight: 24 }, color ? { color } : null]}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  chips: { gap: spacing.sm, paddingRight: spacing.lg, marginTop: spacing.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.lg },
  stat: {
    width: "48.5%", backgroundColor: c.surface, borderRadius: radius.lg, padding: spacing.md, gap: 4,
    borderWidth: 1, borderColor: c.border,
  },
  statValue: { fontWeight: "800", color: c.text },
  savedCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.md },
  savedText: { flex: 1, fontSize: 14, color: c.text, fontWeight: "600" },
  empty: { marginTop: spacing.lg, alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: c.text },
  rankRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm },
  body: { fontSize: 15, color: c.text, fontWeight: "600", flexShrink: 1 },
  value: { fontSize: 14, fontWeight: "800", color: c.text },
  caption: { fontSize: 12, color: c.textMuted, textAlign: "left" },
}));
