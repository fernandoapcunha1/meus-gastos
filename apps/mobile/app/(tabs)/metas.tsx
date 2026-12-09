import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAccounts, useRecurring, useSavings, useRefresh } from "../../src/api/hooks";
import { MonthBars } from "../../src/components/charts";
import { Screen } from "../../src/components/Screen";
import { ErrorState, Loading } from "../../src/components/states";
import { Card, Divider, SectionHeader, TransactionRow } from "../../src/components/ui";
import { dayLabel, monthKeyLabel } from "../../src/format";
import { useMoney } from "../../src/privacy";
import { accountColor, accountLabel, groupColor, groupIcon, groupLabel } from "../../src/present";
import { makeStyles, radius, spacing, useColors, useFont } from "../../src/theme";

const SHORT_MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export default function Planejamento() {
  const colors = useColors();
  const styles = useStyles();
  const font = useFont();
  const money = useMoney();
  const router = useRouter();
  const savings = useSavings(12);
  const recurring = useRecurring();
  const accounts = useAccounts();

  const queries = [savings, recurring, accounts];
  const { refreshing, refresh } = useRefresh();
  const error = queries.find((q) => q.error)?.error;
  if (error) return <Screen title="Planejamento"><ErrorState error={error} onRetry={refresh} /></Screen>;
  if (!savings.data || !recurring.data || !accounts.data) return <Screen title="Planejamento"><Loading /></Screen>;

  const months = savings.data;
  const current = months.find((m) => m.current);
  const past = months.filter((m) => !m.current);
  const goal = current?.goal ?? months[0]?.goal ?? 0;
  const saved = current?.saved ?? 0;
  const pct = goal > 0 ? Math.min(Math.max(saved / goal, 0), 1) : 0;
  const hits = past.filter((m) => m.hit).length;
  const avg = past.length ? past.reduce((s, m) => s + m.saved, 0) / past.length : 0;
  const best = past.reduce<(typeof past)[number] | undefined>((b, m) => (!b || m.saved > b.saved ? m : b), undefined);
  const prev = past.at(-1);
  const maxAbs = Math.max(goal, ...months.map((m) => Math.abs(m.saved)), 1);
  const accountById = Object.fromEntries(accounts.data.map((a) => [a.id, a]));
  const recurringTotal = recurring.data.reduce((s, r) => s + r.average, 0);

  const editButton = (
    <Pressable onPress={() => router.push("/meta")} hitSlop={10} style={styles.edit}>
      <Ionicons name="create-outline" size={18} color={colors.accent} />
      <Text style={styles.editText}>Meta</Text>
    </Pressable>
  );

  return (
    <Screen title="Planejamento" right={editButton} refreshing={refreshing} onRefresh={refresh}>
      <Card style={styles.hero}>
        <Text style={styles.heroLabel}>Guardado em {current ? monthKeyLabel(current.month).toLowerCase() : "este mes"}</Text>
        <Text style={styles.heroValue}>{money(saved)}</Text>
        <View style={styles.heroTrack}>
          <View style={[styles.heroFill, { width: `${pct * 100}%` }]} />
        </View>
        <View style={styles.heroRow}>
          <Text style={styles.heroHint}>meta {money(goal)}</Text>
          <Text style={styles.heroHint}>
            {saved >= goal ? "meta batida!" : `faltam ${money(goal - saved)}`}
          </Text>
        </View>
        {current ? (
          <Text style={styles.heroSmall}>
            Aplicado {money(current.applied)} · Resgatado {money(current.redeemed)}
          </Text>
        ) : null}
      </Card>

      {past.length > 0 ? (
        <View style={styles.stats}>
          <Card style={styles.stat}>
            <Text style={font.caption}>Meses na meta</Text>
            <Text style={styles.statValue}>{hits} de {past.length}</Text>
          </Card>
          <Card style={styles.stat}>
            <Text style={font.caption}>Media guardada</Text>
            <Text style={[styles.statValue, { color: avg < 0 ? colors.expense : colors.text }]}>{money(avg)}</Text>
          </Card>
        </View>
      ) : null}
      {prev && current ? (
        <Text style={styles.compare}>
          {saved >= prev.saved
            ? `Ate agora voce ja guardou ${money(saved - prev.saved)} a mais que em ${monthKeyLabel(prev.month).toLowerCase()}.`
            : `Faltam ${money(prev.saved - saved)} para igualar ${monthKeyLabel(prev.month).toLowerCase()}.`}
          {best ? ` Melhor mes: ${monthKeyLabel(best.month).toLowerCase()} (${money(best.saved)}).` : ""}
        </Text>
      ) : null}

      <SectionHeader title="Historico" />
      <Card>
        <View style={styles.chart}>
          {/* Linha da meta */}
          <View style={[styles.goalLine, { bottom: 24 + (goal / maxAbs) * 110 }]} />
          {months.map((m) => {
            const h = (Math.abs(m.saved) / maxAbs) * 110;
            const color = m.saved < 0 ? colors.expense : m.hit ? colors.income : colors.accent;
            const [, mm] = m.month.split("-").map(Number);
            return (
              <View key={m.month} style={styles.barCol}>
                <View style={{ flex: 1, justifyContent: "flex-end" }}>
                  <View style={[styles.bar, { height: Math.max(h, 3), backgroundColor: color, opacity: m.current ? 0.55 : 1 }]} />
                </View>
                <Text style={styles.barLabel}>{SHORT_MONTHS[mm - 1]}</Text>
              </View>
            );
          })}
        </View>
        <View style={styles.legend}>
          <Legend color={colors.income} label="bateu a meta" />
          <Legend color={colors.accent} label="abaixo" />
          <Legend color={colors.expense} label="negativo" />
        </View>
        <Divider />
        {[...months].reverse().map((m) => (
          <View key={m.month} style={styles.monthRow}>
            <Ionicons
              name={m.current ? "time-outline" : m.hit ? "checkmark-circle" : "close-circle-outline"}
              size={18}
              color={m.current ? colors.textSubtle : m.hit ? colors.income : colors.textSubtle}
            />
            <Text style={[font.body, { flex: 1 }]}>
              {monthKeyLabel(m.month)}{m.current ? " (em andamento)" : ""}
            </Text>
            <Text style={[styles.monthValue, { color: m.saved < 0 ? colors.expense : colors.text }]}>{money(m.saved)}</Text>
          </View>
        ))}
        <Text style={styles.footnote}>
          Guardado = quanto voce aplicou nos investimentos (CDB, caixinha, previdencia...) menos o que resgatou
          no mes. O historico comeca no primeiro mes com dados de todas as contas.
        </Text>
      </Card>

      {months.length > 1 ? (
        <>
          <SectionHeader title="Entradas e gastos" />
          <Card>
            <MonthBars data={months.map((m) => ({ month: m.month, income: m.income, expenses: m.expenses }))} />
            <Text style={styles.footnote}>
              Toque num mes para ver os valores. Transferencias entre suas contas, pagamento de fatura e
              aplicacoes ficam de fora.
            </Text>
          </Card>
        </>
      ) : null}

      <SectionHeader title="Gastos recorrentes" />
      {recurring.data.length === 0 ? (
        <Text style={styles.footnote}>Nenhum gasto recorrente encontrado nos ultimos 6 meses.</Text>
      ) : (
        <>
          <Text style={styles.compare}>Cerca de {money(recurringTotal)} por mes em contas que se repetem.</Text>
          <Card style={{ paddingVertical: spacing.xs }}>
            {recurring.data.map((r, i) => {
              const acc = accountById[r.accountId];
              return (
                <View key={`${r.accountId}-${r.key}`}>
                  {i > 0 ? <Divider /> : null}
                  <TransactionRow
                    icon={groupIcon(r.group)}
                    iconColor={groupColor(r.group)}
                    title={r.description}
                    subtitle={`${groupLabel(r.group)} · ${accountLabel(acc)} · ${r.months} meses · ultimo ${dayLabel(r.lastDate)}`}
                    amount={-r.average}
                  />
                </View>
              );
            })}
          </Card>
        </>
      )}
    </Screen>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  const styles = useStyles();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: color }} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors, font) => ({
  edit: { flexDirection: "row", alignItems: "center", gap: 4, paddingBottom: 4 },
  editText: { color: colors.accent, fontWeight: "700" },
  hero: { backgroundColor: colors.primarySolid, borderColor: colors.primarySolid, marginTop: spacing.md, padding: spacing.xl, gap: spacing.sm },
  heroLabel: { color: "#ffffffcc", fontSize: 14, fontWeight: "600" },
  heroValue: { color: "#fff", fontSize: 32, fontWeight: "700" },
  heroTrack: { height: 10, borderRadius: 5, backgroundColor: "#ffffff33", overflow: "hidden", marginTop: spacing.xs },
  heroFill: { height: 10, borderRadius: 5, backgroundColor: "#fff" },
  heroRow: { flexDirection: "row", justifyContent: "space-between" },
  heroHint: { color: "#ffffffcc", fontSize: 13 },
  heroSmall: { color: "#ffffffb3", fontSize: 12, marginTop: spacing.xs },
  stats: { flexDirection: "row", gap: spacing.md, marginTop: spacing.md },
  stat: { flex: 1, gap: 4 },
  statValue: { fontSize: 18, fontWeight: "700", color: colors.text },
  compare: { fontSize: 13, color: colors.textMuted, marginTop: spacing.md, lineHeight: 19 },
  chart: { height: 150, flexDirection: "row", alignItems: "stretch", gap: 6 },
  goalLine: { position: "absolute", left: 0, right: 0, borderTopWidth: 1, borderStyle: "dashed", borderColor: colors.textSubtle },
  barCol: { flex: 1, alignItems: "stretch" },
  bar: { borderTopLeftRadius: radius.sm / 2, borderTopRightRadius: radius.sm / 2 },
  barLabel: { fontSize: 11, color: colors.textSubtle, textAlign: "center", marginTop: 6, height: 18 },
  legend: { flexDirection: "row", gap: spacing.lg, justifyContent: "center", marginTop: spacing.md, marginBottom: spacing.sm },
  legendText: { fontSize: 11, color: colors.textMuted },
  monthRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 10 },
  monthValue: { fontSize: 15, fontWeight: "600" },
  footnote: { fontSize: 12, color: colors.textSubtle, marginTop: spacing.md, lineHeight: 17 },
}));
