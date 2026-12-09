import { todayBR } from "@meus-gastos/core";
import { isGroupKey, type Account } from "@meus-gastos/shared";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useAccounts, useGroupExpenses, useGroupHistory } from "../../src/api/hooks";
import { SimpleBars } from "../../src/components/charts";
import { MonthSwitcher } from "../../src/components/MonthSwitcher";
import { ErrorState, Loading } from "../../src/components/states";
import { Card, Divider, IconBubble, SectionHeader, TransactionRow } from "../../src/components/ui";
import { dayLabel, monthEnd, monthShort, monthStart } from "../../src/format";
import { useMoney } from "../../src/privacy";
import { accountLabel, groupColor, groupIcon, groupLabel } from "../../src/present";
import { makeStyles, readableOn, spacing, useColors } from "../../src/theme";

/** Um tipo de gasto: historico de 6 meses, media e lancamentos do mes. */
export default function CategoriaDetalhe() {
  const params = useLocalSearchParams<{ group: string; month?: string }>();
  if (!isGroupKey(params.group)) return <ErrorState error={new Error("Categoria nao encontrada.")} />;
  return <Detalhe group={params.group} initialMonth={params.month} />;
}

function Detalhe({ group, initialMonth }: { group: Parameters<typeof groupLabel>[0]; initialMonth?: string }) {
  const c = useColors();
  const s = useStyles();
  const money = useMoney();
  const router = useRouter();
  const thisMonth = todayBR().slice(0, 7);
  const [month, setMonth] = useState(initialMonth && initialMonth <= thisMonth ? initialMonth : thisMonth);
  const history = useGroupHistory(group, month);
  const txs = useGroupExpenses(group, monthStart(month), monthEnd(month));
  const accounts = useAccounts();
  const color = groupColor(group);

  const error = history.error ?? txs.error ?? accounts.error;
  if (error) return <ErrorState error={error} />;
  if (!history.data || !txs.data || !accounts.data) return <Loading />;
  const accountById = Object.fromEntries(accounts.data.map((a) => [a.id, a])) as Record<string, Account>;
  const total = history.data[history.data.length - 1]?.total ?? 0;
  const avg = history.data.reduce((sum, h) => sum + h.total, 0) / history.data.length;

  return (
    <ScrollView contentContainerStyle={s.content}>
      <Stack.Screen options={{ title: groupLabel(group) }} />
      <View style={s.head}>
        <IconBubble name={groupIcon(group)} color={color} size={52} />
        <View style={{ flex: 1 }}>
          <Text style={s.caption}>Gasto no mês</Text>
          <Text style={s.value} numberOfLines={1}>{money(total)}</Text>
          <Text style={s.caption}>média de 6 meses: {money(avg)}</Text>
        </View>
      </View>
      <MonthSwitcher month={month} current={thisMonth} onChange={setMonth} />

      <SectionHeader title="Últimos 6 meses" />
      <Card>
        <SimpleBars key={month} color={readableOn(color, c)} data={history.data.map((h) => ({ label: monthShort(h.month), value: h.total }))} />
      </Card>

      <SectionHeader title={`Lançamentos (${txs.data.length})`} />
      <Card style={{ paddingVertical: spacing.xs }}>
        {txs.data.length === 0 ? <Text style={[s.caption, { padding: spacing.lg, textAlign: "center" }]}>Nada neste mês.</Text> : null}
        {txs.data.map((t, i) => (
          <View key={t.id}>
            {i > 0 ? <Divider /> : null}
            <TransactionRow
              icon={groupIcon(t.group)}
              iconColor={color}
              title={t.description}
              subtitle={`${accountLabel(accountById[t.accountId])} · ${dayLabel(t.date)}`}
              amount={t.amount}
              badge={t.status === "PENDING" ? "pendente" : undefined}
              onPress={() => router.push(`/transacao/${encodeURIComponent(t.id)}`)}
            />
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}

const useStyles = makeStyles((c) => ({
  content: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.lg, marginBottom: spacing.sm },
  value: { fontSize: 28, fontWeight: "800", color: c.text },
  caption: { fontSize: 13, color: c.textMuted },
}));
