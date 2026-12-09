import { useRouter } from "expo-router";
import { isDebitCardPurchase, type Account, type Transaction } from "@meus-gastos/shared";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useAccounts, useCards, useTransactions, useRefresh } from "../../src/api/hooks";
import { Screen } from "../../src/components/Screen";
import { ErrorState, Loading } from "../../src/components/states";
import { Card, Divider, SectionHeader, TransactionRow } from "../../src/components/ui";
import { dayLabel, fullDate, monthKeyLabel } from "../../src/format";
import { useMoney, usePrivacy } from "../../src/privacy";
import { accountColor, accountLabel, groupColor, groupIcon } from "../../src/present";
import { makeStyles, radius, spacing } from "../../src/theme";

const DAYS = 45;

type Entry = { key: string; type: "credit" | "debit"; account: Account };

function monthOf(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Compras no cartao de debito de uma conta (gastos reconhecidos pela descricao). */
function debitPurchases(list: Transaction[], accountId: string): Transaction[] {
  return list.filter((t) => t.accountId === accountId && t.amount < 0 && !t.internal && isDebitCardPurchase(t.description));
}

export default function Cartoes() {
  const styles = useStyles();
  const money = useMoney();
  const { hidden } = usePrivacy();
  const router = useRouter();
  const accounts = useAccounts();
  const summaries = useCards();
  // Cartoes de credito e, para cada conta conectada, o cartao de debito dela.
  const entries: Entry[] = [
    ...(accounts.data ?? []).filter((a) => a.kind === "CREDIT").map((a) => ({ key: `c:${a.id}`, type: "credit" as const, account: a })),
    ...(accounts.data ?? [])
      .filter((a) => a.kind === "BANK" && a.source === "pluggy")
      .map((a) => ({ key: `d:${a.id}`, type: "debit" as const, account: a })),
  ];
  const [selectedKey, setSelectedKey] = useState<string>();
  const entry = entries.find((e) => e.key === selectedKey) ?? entries[0];
  const card = entry?.account;
  const from = useMemo(() => new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10), []);
  const txs = useTransactions({ accountId: card?.id, from, limit: 1000 });
  // Todas as contas no periodo: o gasto no debito de cada cartao aparece no seletor.
  const recent = useTransactions({ from, limit: 10000 });

  const { refreshing, refresh } = useRefresh();
  const error = accounts.error ?? summaries.error ?? txs.error ?? recent.error;
  if (error) return <Screen title="Cartoes"><ErrorState error={error} onRetry={refresh} /></Screen>;
  if (!accounts.data || !summaries.data) return <Screen title="Cartoes"><Loading /></Screen>;
  const billOf = (id: string) => summaries.data.find((c) => c.accountId === id);
  if (!entry || !card) return <Screen title="Cartoes"><Text style={styles.hint}>Nenhum cartao encontrado.</Text></Screen>;

  const month = monthOf(new Date().toISOString());
  const debitMonthTotal = (accountId: string) =>
    debitPurchases(recent.data ?? [], accountId)
      .filter((t) => monthOf(t.date) === month)
      .reduce((sum, t) => sum - t.amount, 0);

  const color = accountColor(card);
  const selector = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.selector}>
      {entries.map((e) => (
        <Pressable
          key={e.key}
          onPress={() => setSelectedKey(e.key)}
          style={[
            styles.cardVisual,
            entries.length <= 2 ? { flex: 1 } : { width: 165 },
            { backgroundColor: accountColor(e.account) },
            e.key !== entry.key && styles.cardInactive,
          ]}
        >
          <Text style={styles.cardBrand}>{e.account.institution}</Text>
          <Text style={styles.cardName} numberOfLines={1}>
            {e.type === "debit" ? "Cartao de debito" : [accountLabel(e.account), e.account.brand].filter(Boolean).join(" · ")}
          </Text>
          <Text style={styles.cardLabel}>{e.type === "debit" ? "Gasto no mes" : "Fatura aberta"}</Text>
          <Text style={styles.cardValue}>{money(e.type === "debit" ? debitMonthTotal(e.account.id) : billOf(e.account.id)?.openBill ?? 0)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );

  if (entry.type === "debit") {
    const purchases = debitPurchases(txs.data ?? [], card.id);
    const thisMonth = purchases.filter((t) => monthOf(t.date) === month);
    const total = thisMonth.reduce((sum, t) => sum - t.amount, 0);
    return (
      <Screen title="Cartoes" refreshing={refreshing} onRefresh={refresh}>
        {selector}
        <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Gasto no debito em {monthKeyLabel(month)}</Text>
            <Text style={styles.value}>{money(total)}</Text>
          </View>
          <Text style={styles.hint}>
            {thisMonth.length} {thisMonth.length === 1 ? "compra" : "compras"}
            {thisMonth.length > 0 ? ` · media de ${money(total / thisMonth.length)} por compra` : ""}
          </Text>
          <Divider />
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Saldo da {accountLabel(card)}</Text>
            <Text style={styles.value}>{money(card.balance)}</Text>
          </View>
          <Text style={styles.hint}>
            No debito a compra sai direto da conta. O app reconhece as compras pela descricao do extrato
            (ex.: "DEBITO VISA ELECTRON"); Pix e transferencias ficam de fora.
          </Text>
        </Card>

        <SectionHeader title={`Compras no debito (${DAYS} dias)`} />
        {!txs.data ? (
          <Loading />
        ) : (
          <Card style={{ paddingVertical: spacing.xs }}>
            {purchases.length === 0 ? <Text style={[styles.hint, { padding: spacing.lg }]}>Nenhuma compra no debito.</Text> : null}
            {purchases.map((t, i) => (
              <View key={t.id}>
                {i > 0 ? <Divider /> : null}
                <TransactionRow
                  icon={groupIcon(t.group)}
                  iconColor={groupColor(t.group)}
                  title={t.description}
                  subtitle={dayLabel(t.date)}
                  amount={t.amount}
                  badge={t.status === "PENDING" ? "pendente" : undefined}
                  onPress={() => router.push(`/transacao/${encodeURIComponent(t.id)}`)}
                />
              </View>
            ))}
          </Card>
        )}
      </Screen>
    );
  }

  const used = card.creditLimit != null && card.availableLimit != null ? card.creditLimit - card.availableLimit : undefined;
  const usedPct = used != null && card.creditLimit ? Math.min(Math.max(used / card.creditLimit, 0), 1) : 0;
  const list = txs.data ?? [];
  const bill = billOf(card.id);
  // Parcelas que caem na fatura aberta (as futuras aparecem em "Proximas faturas").
  const installments = list.filter((t) => t.installment && t.installment.total > 1 && !t.billId && !t.internal);
  const lastBillDue = bill?.lastBill ? new Date(bill.lastBill.dueDate) : undefined;
  const lastBillOpen = lastBillDue ? lastBillDue.getTime() >= Date.now() - 864e5 : false;

  return (
    <Screen title="Cartoes" refreshing={refreshing} onRefresh={refresh}>
      {selector}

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
                iconColor={groupColor(t.group)}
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

const useStyles = makeStyles((colors, font) => ({
  selector: { flexGrow: 1, gap: spacing.md, marginTop: spacing.md },
  cardVisual: { borderRadius: radius.lg, padding: spacing.lg, minHeight: 150, justifyContent: "flex-end", gap: 2 },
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
}));
