import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { Screen } from "../../src/components/Screen";
import { Card, Divider, IconBubble, SectionHeader, TransactionRow, type IconName } from "../../src/components/ui";
import { accounts, categoryIcon, institutionColor, investments, transactions } from "../../src/data/mock";
import { benefits, useVales } from "../../src/data/vales";
import { dayLabel, fullDate, money, monthLabel, rateLabel } from "../../src/format";
import { colors, font, radius, spacing } from "../../src/theme";

function isThisMonth(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
}

export default function Inicio() {
  const router = useRouter();
  const vales = useVales();

  const bankBalance = accounts.filter((a) => a.kind === "BANK").reduce((s, a) => s + a.balance, 0);
  const invested = investments.reduce((s, i) => s + i.balance, 0);
  const monthTxs = transactions.filter((t) => isThisMonth(t.date));
  const income = monthTxs.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const valeExpenses = vales.entries.filter((e) => e.kind === "expense" && isThisMonth(e.date));
  const expenses =
    monthTxs.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0) -
    valeExpenses.reduce((s, e) => s + e.amount, 0);

  // Gastos por categoria no mes (vales entram como "Vales").
  const byCategory = new Map<string, number>();
  for (const t of monthTxs) {
    if (t.amount < 0) byCategory.set(t.category ?? "Outros", (byCategory.get(t.category ?? "Outros") ?? 0) - t.amount);
  }
  const valesTotal = valeExpenses.reduce((s, e) => s + e.amount, 0);
  if (valesTotal > 0) byCategory.set("Vales", valesTotal);
  const topCategories = [...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const maxCategory = topCategories[0]?.[1] ?? 1;

  const cards = accounts.filter((a) => a.kind === "CREDIT");
  const accountById = Object.fromEntries(accounts.map((a) => [a.id, a]));

  return (
    <Screen title="Meus Gastos" subtitle={monthLabel(new Date())}>
      <Card style={styles.hero}>
        <Text style={styles.heroLabel}>Total investido</Text>
        <Text style={styles.heroValue}>{money(invested)}</Text>
        <View style={styles.heroStats}>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatLabel}>Em conta</Text>
            <Text style={styles.heroStatValue}>{money(bankBalance)}</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroStat}>
            <Text style={styles.heroStatLabel}>Patrimonio</Text>
            <Text style={styles.heroStatValue}>{money(invested + bankBalance)}</Text>
          </View>
        </View>
      </Card>

      <View style={[styles.grid, { marginTop: spacing.md }]}>
        <Card style={styles.gridItem}>
          <Text style={font.caption}>Entradas no mes</Text>
          <Text style={[styles.gridValue, { color: colors.income }]}>{money(income)}</Text>
        </Card>
        <Card style={styles.gridItem}>
          <Text style={font.caption}>Gastos no mes</Text>
          <Text style={[styles.gridValue, { color: colors.expense }]}>{money(Math.abs(expenses))}</Text>
        </Card>
      </View>

      <SectionHeader title="Investimentos" />
      <Card style={{ paddingVertical: spacing.xs }}>
        {investments.map((inv, i) => (
          <View key={inv.id}>
            {i > 0 ? <Divider /> : null}
            <View style={styles.invRow}>
              <IconBubble name="trending-up-outline" color={institutionColor[inv.institution]} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={font.body} numberOfLines={1}>{inv.name}</Text>
                <Text style={font.caption} numberOfLines={1}>
                  {[rateLabel(inv.rate, inv.rateType), inv.dueDate ? `vence ${fullDate(inv.dueDate)}` : "liquidez diaria"].filter(Boolean).join(" · ")}
                </Text>
              </View>
              <Text style={styles.invValue}>{money(inv.balance)}</Text>
            </View>
          </View>
        ))}
      </Card>

      <SectionHeader title="Faturas abertas" action="Ver cartoes" onAction={() => router.push("/cartoes")} />
      <View style={styles.grid}>
        {cards.map((c) => (
          <Card key={c.id} style={styles.gridItem}>
            <View style={[styles.dot, { backgroundColor: institutionColor[c.institution] }]} />
            <Text style={font.caption} numberOfLines={1}>{c.name}</Text>
            <Text style={styles.gridValue}>{money(c.balance)}</Text>
            <Text style={styles.gridHint}>vence dia {c.dueDay}</Text>
          </Card>
        ))}
      </View>

      <SectionHeader title="Vales" action="Lancar" onAction={() => router.push("/vales")} />
      <View style={styles.grid}>
        {benefits.map((b) => (
          <Card key={b.id} style={styles.gridItem}>
            <View style={[styles.dot, { backgroundColor: b.color }]} />
            <Text style={font.caption} numberOfLines={1}>{b.name.replace("Alelo ", "")}</Text>
            <Text style={styles.gridValue}>{money(vales.balance(b.id))}</Text>
            <Text style={styles.gridHint}>saldo disponivel</Text>
          </Card>
        ))}
      </View>

      <SectionHeader title="Para onde foi o dinheiro" />
      <Card>
        {topCategories.map(([name, value], i) => (
          <View key={name} style={[styles.catRow, i > 0 && { marginTop: spacing.md }]}>
            <IconBubble name={(name === "Vales" ? "ticket-outline" : categoryIcon[name] ?? "pricetag-outline") as IconName} color={colors.primary} size={34} />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={styles.catTop}>
                <Text style={font.body}>{name}</Text>
                <Text style={styles.catValue}>{money(value)}</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${(value / maxCategory) * 100}%` }]} />
              </View>
            </View>
          </View>
        ))}
      </Card>

      <SectionHeader title="Ultimas transacoes" action="Ver todas" onAction={() => router.push("/transacoes")} />
      <Card style={{ paddingVertical: spacing.xs }}>
        {transactions.slice(0, 5).map((t, i) => {
          const acc = accountById[t.accountId];
          return (
            <View key={t.id}>
              {i > 0 ? <Divider /> : null}
              <TransactionRow
                icon={(categoryIcon[t.category ?? ""] ?? "pricetag-outline") as IconName}
                iconColor={institutionColor[acc.institution]}
                title={t.description}
                subtitle={`${acc.name} · ${dayLabel(t.date)}`}
                amount={t.amount}
                badge={t.status === "PENDING" ? "pendente" : undefined}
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
  gridItem: { flex: 1, gap: 4 },
  dot: { width: 10, height: 10, borderRadius: 5, marginBottom: 4 },
  gridValue: { fontSize: 18, fontWeight: "700", color: colors.text },
  gridHint: { fontSize: 12, color: colors.textSubtle },
  invRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md },
  invValue: { fontSize: 15, fontWeight: "700", color: colors.text },
  catRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  catTop: { flexDirection: "row", justifyContent: "space-between" },
  catValue: { fontSize: 14, fontWeight: "600", color: colors.text },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
});
