import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, SectionList, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAccounts, useTransactions, useRefresh } from "../../src/api/hooks";
import { ErrorState, Loading } from "../../src/components/states";
import { Chip, Divider, TransactionRow, type IconName } from "../../src/components/ui";
import { dayLabel } from "../../src/format";
import { useMoney, usePrivacy } from "../../src/privacy";
import { accountColor, accountLabel, groupColor, groupIcon, groupLabel } from "../../src/present";
import { makeStyles, radius, spacing, useColors, useFont } from "../../src/theme";

/** "todas", "cartoes", "manuais" ou "inst:<instituicao>" (um filtro por banco conectado). */
type Filter = string;

const DAYS = 90;

type Row = {
  id: string; date: string; title: string; subtitle: string; amount: number;
  icon: IconName; color: string; badge?: string; filters: Filter[]; internal: boolean;
};

export default function Transacoes() {
  const colors = useColors();
  const styles = useStyles();
  const font = useFont();
  const money = useMoney();
  const { hidden } = usePrivacy();
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("todas");
  const [search, setSearch] = useState("");
  const from = useMemo(() => new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10), []);
  const accounts = useAccounts();
  const txs = useTransactions({ from, limit: 5000 });

  // Filtros so do que existe: um por instituicao conectada, cartoes e lancamentos manuais.
  const filters = useMemo<{ id: Filter; label: string }[]>(() => {
    const list = accounts.data ?? [];
    const institutions = [...new Set(list.filter((a) => a.source === "pluggy" && a.institution).map((a) => a.institution!))];
    return [
      { id: "todas", label: "Todas" },
      ...institutions.sort().map((i) => ({ id: `inst:${i}`, label: i })),
      ...(list.some((a) => a.kind === "CREDIT") ? [{ id: "cartoes", label: "Cartoes" }] : []),
      ...(list.some((a) => a.source === "manual") ? [{ id: "manuais", label: "Manuais" }] : []),
    ];
  }, [accounts.data]);

  const rows = useMemo<Row[]>(() => {
    if (!accounts.data || !txs.data) return [];
    const byId = Object.fromEntries(accounts.data.map((a) => [a.id, a]));
    return txs.data.map((t) => {
      const acc = byId[t.accountId];
      const extras = [
        t.installment ? `${t.installment.number}/${t.installment.total}` : null,
        t.originalCurrency ? `${t.originalCurrency} ${(hidden ? "••••" : Math.abs(t.originalAmount ?? 0).toFixed(2))}` : null,
      ].filter(Boolean);
      const tags: Filter[] = ["todas"];
      if (acc?.source === "pluggy" && acc.institution) tags.push(`inst:${acc.institution}`);
      if (acc?.kind === "CREDIT") tags.push("cartoes");
      if (t.source === "manual") tags.push("manuais");
      return {
        id: t.id,
        date: t.date,
        title: t.description,
        subtitle: [accountLabel(acc), t.internal ? "Interno" : groupLabel(t.group), ...extras].filter(Boolean).join(" · "),
        amount: t.amount,
        icon: groupIcon(t.group),
        color: groupColor(t.group),
        badge: t.status === "PENDING" && !t.internal ? "pendente" : undefined,
        filters: tags,
        internal: t.internal,
      };
    });
  }, [accounts.data, txs.data]);

  const sections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const visible = rows.filter(
      (r) => r.filters.includes(filter) && (!q || r.title.toLowerCase().includes(q) || r.subtitle.toLowerCase().includes(q)),
    );
    const groups = new Map<string, Row[]>();
    for (const r of visible) {
      const key = dayLabel(r.date);
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    return [...groups.entries()].map(([title, data]) => ({
      title,
      // Movimentacoes internas (aplicacao, resgate, fatura) nao entram no total do dia.
      total: data.filter((r) => !r.internal).reduce((s, r) => s + r.amount, 0),
      data,
    }));
  }, [rows, filter, search]);

  const error = accounts.error ?? txs.error;
  const { refreshing, refresh } = useRefresh();

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.top}>
        <Text style={font.title}>Transacoes</Text>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Buscar"
          placeholderTextColor={colors.textSubtle}
          style={styles.search}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {filters.map((f) => (
            <Chip key={f.id} label={f.label} active={filter === f.id} onPress={() => setFilter(f.id)} />
          ))}
        </ScrollView>
      </View>
      {error ? (
        <ErrorState error={error} onRetry={refresh} />
      ) : !txs.data || !accounts.data ? (
        <Loading />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(r) => r.id}
          contentContainerStyle={styles.list}
          stickySectionHeadersEnabled={false}
          initialNumToRender={20}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} />
          }
          renderSectionHeader={({ section }) => (
            <View style={styles.dayHeader}>
              <Text style={styles.dayTitle}>{section.title}</Text>
              <Text style={styles.dayTotal}>{money(section.total, { signed: true })}</Text>
            </View>
          )}
          renderItem={({ item, index, section }) => (
            <View
              style={[
                styles.item,
                index === 0 && { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
                index === section.data.length - 1 && { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
              ]}
            >
              {index > 0 ? <Divider /> : null}
              <TransactionRow
                icon={item.icon}
                iconColor={item.color}
                title={item.title}
                subtitle={item.subtitle}
                amount={item.amount}
                badge={item.badge}
                internal={item.internal}
                onPress={() => router.push(`/transacao/${encodeURIComponent(item.id)}`)}
              />
            </View>
          )}
          ListEmptyComponent={<Text style={styles.empty}>Nenhuma transacao nos ultimos {DAYS} dias.</Text>}
        />
      )}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors, font) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  top: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md },
  search: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  chips: { gap: spacing.sm, paddingBottom: spacing.sm },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl * 2 },
  dayHeader: { flexDirection: "row", justifyContent: "space-between", marginTop: spacing.lg, marginBottom: spacing.xs },
  dayTitle: { fontSize: 13, fontWeight: "700", color: colors.textMuted, textTransform: "capitalize" },
  dayTotal: { fontSize: 13, color: colors.textSubtle },
  item: { backgroundColor: colors.surface, paddingHorizontal: spacing.md },
  empty: { textAlign: "center", color: colors.textMuted, marginTop: spacing.xl },
}));
