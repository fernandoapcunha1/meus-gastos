import { useMemo, useState } from "react";
import { ScrollView, SectionList, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Chip, Divider, TransactionRow, type IconName } from "../../src/components/ui";
import { accounts, categoryIcon, institutionColor, transactions } from "../../src/data/mock";
import { benefits, useVales } from "../../src/data/vales";
import { dayLabel, money } from "../../src/format";
import { colors, font, radius, spacing } from "../../src/theme";

type Filter = "todas" | "bradesco" | "nubank" | "cartoes" | "vales";

const filters: { id: Filter; label: string }[] = [
  { id: "todas", label: "Todas" },
  { id: "bradesco", label: "Bradesco" },
  { id: "nubank", label: "Nubank" },
  { id: "cartoes", label: "Cartoes" },
  { id: "vales", label: "Vales" },
];

/** Linha unificada: transacoes dos bancos + gastos dos vales. */
type Row = {
  id: string; date: string; title: string; subtitle: string; amount: number;
  icon: IconName; color: string; badge?: string; source: Filter[];
};

export default function Transacoes() {
  const vales = useVales();
  const [filter, setFilter] = useState<Filter>("todas");
  const [search, setSearch] = useState("");

  const rows = useMemo<Row[]>(() => {
    const accountById = Object.fromEntries(accounts.map((a) => [a.id, a]));
    const bank: Row[] = transactions.map((t) => {
      const acc = accountById[t.accountId];
      const extras = [
        t.installment ? `${t.installment.number}/${t.installment.total}` : null,
        t.originalCurrency ? `${t.originalCurrency} ${Math.abs(t.originalAmount ?? 0).toFixed(2)}` : null,
      ].filter(Boolean);
      return {
        id: t.id,
        date: t.date,
        title: t.description,
        subtitle: [acc.name, t.category, ...extras].filter(Boolean).join(" · "),
        amount: t.amount,
        icon: (categoryIcon[t.category ?? ""] ?? "pricetag-outline") as IconName,
        color: institutionColor[acc.institution],
        badge: t.status === "PENDING" ? "pendente" : undefined,
        source: ["todas", acc.institution, ...(acc.kind === "CREDIT" ? (["cartoes"] as const) : [])],
      };
    });
    const vale: Row[] = vales.entries.map((e) => {
      const b = benefits.find((x) => x.id === e.benefitId)!;
      return {
        id: e.id,
        date: e.date,
        title: e.description,
        subtitle: b.name,
        amount: e.kind === "credit" ? e.amount : -e.amount,
        icon: b.icon as IconName,
        color: b.color,
        source: ["todas", "vales"],
      };
    });
    return [...bank, ...vale].sort((a, b) => b.date.localeCompare(a.date));
  }, [vales.entries]);

  const sections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const visible = rows.filter((r) => r.source.includes(filter) && (!q || r.title.toLowerCase().includes(q)));
    const groups = new Map<string, Row[]>();
    for (const r of visible) {
      const key = dayLabel(r.date);
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    return [...groups.entries()].map(([title, data]) => ({
      title,
      total: data.reduce((s, r) => s + r.amount, 0),
      data,
    }));
  }, [rows, filter, search]);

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
      <SectionList
        sections={sections}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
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
            />
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>Nenhuma transacao encontrada.</Text>}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
});
