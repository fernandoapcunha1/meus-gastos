import Ionicons from "@expo/vector-icons/Ionicons";
import type { Account, Transaction } from "@meus-gastos/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import {
  useAccounts, useDeleteAccount, useDeleteManual, useRefresh, useSetAccountBalance, useTransactions,
} from "../../src/api/hooks";
import { Screen } from "../../src/components/Screen";
import { ErrorState, Loading } from "../../src/components/states";
import { Card, Divider, IconBubble, SectionHeader, TransactionRow, type IconName } from "../../src/components/ui";
import { dayLabel, parseMoney } from "../../src/format";
import { useMoney } from "../../src/privacy";
import { accountColor, accountLabel, groupColor, groupIcon, VALE_IDS } from "../../src/present";
import { makeStyles, radius, spacing, useColors, useFont } from "../../src/theme";

const ICONS: Record<string, IconName> = {
  [VALE_IDS.refeicao]: "restaurant-outline",
  [VALE_IDS.alimentacao]: "cart-outline",
};

function accountIcon(a: Account): IconName {
  return ICONS[a.id] ?? (a.kind === "BENEFIT" ? "ticket-outline" : "wallet-outline");
}

/** Gasto do mes (local) de uma conta, sem movimentacoes internas. */
function spentThisMonth(txs: Transaction[], accountId: string): number {
  const d = new Date();
  const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  return txs
    .filter((t) => t.accountId === accountId && t.amount < 0 && !t.internal && t.date.startsWith(month))
    .reduce((s, t) => s - t.amount, 0);
}

export default function Contas() {
  const colors = useColors();
  const styles = useStyles();
  const font = useFont();
  const money = useMoney();
  const router = useRouter();
  const accounts = useAccounts();
  const txs = useTransactions({ source: "manual", limit: 300 });
  const removeTx = useDeleteManual();
  const removeAccount = useDeleteAccount();
  const setBalance = useSetAccountBalance();
  const [editing, setEditing] = useState<Account | null>(null);
  const [balanceText, setBalanceText] = useState("");
  const [menuFor, setMenuFor] = useState<Account | null>(null);

  const { refreshing, refresh } = useRefresh();
  const error = accounts.error ?? txs.error;
  if (error) return <Screen title="Contas"><ErrorState error={error} onRetry={refresh} /></Screen>;
  if (!accounts.data || !txs.data) return <Screen title="Contas"><Loading /></Screen>;

  const manual = accounts.data.filter((a) => a.source === "manual");
  const accountById = Object.fromEntries(accounts.data.map((a) => [a.id, a]));

  const open = (accountId: string, kind: "credit" | "expense") =>
    router.push({ pathname: "/novo-lancamento", params: { accountId, kind } });

  // Menu proprio: o alerta do Android mostra no maximo 3 botoes.
  const options = (a: Account) => setMenuFor(a);
  const menuItems = (a: Account): { label: string; icon: IconName; danger?: boolean; run: () => void }[] => [
    {
      label: "Importar extrato",
      icon: "document-text-outline",
      run: () => router.push({ pathname: "/importar-extrato", params: { accountId: a.id } }),
    },
    {
      label: "Ajustar saldo",
      icon: "create-outline",
      run: () => {
        setBalanceText("");
        setEditing(a);
      },
    },
    { label: "Apagar conta", icon: "trash-outline", danger: true, run: () => confirmDelete(a) },
  ];

  const confirmDelete = (a: Account) =>
    Alert.alert(
      `Apagar ${accountLabel(a)}?`,
      "A conta e todos os lancamentos dela saem do app. Isso nao pode ser desfeito.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Apagar",
          style: "destructive",
          onPress: () => removeAccount.mutate(a.id, { onError: (e) => Alert.alert("Nao apagou", e.message) }),
        },
      ],
    );

  const saveBalance = () => {
    if (!editing) return;
    const negative = balanceText.trim().startsWith("-");
    const value = parseMoney(balanceText);
    if (!Number.isFinite(value)) return;
    setBalance.mutate(
      { id: editing.id, balance: negative ? -value : value },
      { onSuccess: () => setEditing(null), onError: (e) => Alert.alert("Nao salvou", e.message) },
    );
  };

  const confirmRemove = (t: Transaction) =>
    Alert.alert("Apagar lancamento?", `${t.description} · ${money(t.amount)}`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Apagar",
        style: "destructive",
        onPress: () => removeTx.mutate(t.id, { onError: (e) => Alert.alert("Nao apagou", e.message) }),
      },
    ]);

  const newAccount = (
    <Pressable onPress={() => router.push("/nova-conta")} hitSlop={10}>
      <Ionicons name="add-circle-outline" size={28} color={colors.primary} />
    </Pressable>
  );

  return (
    <Screen title="Contas" right={newAccount} refreshing={refreshing} onRefresh={refresh}>
      <Text style={styles.tip}>Contas que voce mesmo lanca. Toque nos tres pontos para importar extrato, ajustar o saldo ou apagar.</Text>

      {manual.length === 0 ? (
        <Card style={{ marginTop: spacing.md }}>
          <Text style={styles.empty}>Nenhuma conta manual. Crie uma (ex.: Carteira) no botao +.</Text>
        </Card>
      ) : null}

      {manual.map((a) => {
        const color = accountColor(a);
        return (
          <Card key={a.id} style={styles.account}>
            <View style={styles.accountTop}>
              <IconBubble name={accountIcon(a)} color={color} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.accountName}>{accountLabel(a)}</Text>
                <Text style={styles.accountHint}>Gasto no mes: {money(spentThisMonth(txs.data, a.id))}</Text>
              </View>
              <Pressable onPress={() => options(a)} hitSlop={12}>
                <Ionicons name="ellipsis-vertical" size={20} color={colors.textMuted} />
              </Pressable>
            </View>
            <Text style={styles.balanceLabel}>Saldo</Text>
            <Text style={[styles.balance, { color: a.balance < 0 ? colors.expense : color }]}>{money(a.balance)}</Text>
            <View style={styles.actions}>
              <ActionButton icon="remove-circle-outline" label="Gastei" color={color} filled onPress={() => open(a.id, "expense")} />
              <ActionButton icon="add-circle-outline" label="Recebi" color={color} onPress={() => open(a.id, "credit")} />
            </View>
          </Card>
        );
      })}

      <Pressable onPress={() => router.push("/nova-conta")} style={styles.addAccount}>
        <Ionicons name="add" size={20} color={colors.primary} />
        <Text style={styles.addAccountText}>Nova conta</Text>
      </Pressable>
      <Pressable onPress={() => router.push("/importar-extrato")} style={styles.addAccount}>
        <Ionicons name="document-text-outline" size={20} color={colors.primary} />
        <Text style={styles.addAccountText}>Importar extrato do banco (OFX/CSV)</Text>
      </Pressable>

      <SectionHeader title="Lancamentos" />
      <Text style={styles.tip}>Toque para ver ou corrigir a categoria; segure para apagar.</Text>
      <Card style={{ paddingVertical: spacing.xs }}>
        {txs.data.length === 0 ? (
          <Text style={styles.empty}>Nenhum lancamento ainda.</Text>
        ) : (
          txs.data.map((t, i) => {
            const acc = accountById[t.accountId];
            return (
              <View key={t.id}>
                {i > 0 ? <Divider /> : null}
                <TransactionRow
                  icon={t.amount > 0 && !t.internal ? "arrow-down-circle" : groupIcon(t.group)}
                  iconColor={groupColor(t.group)}
                  title={t.description}
                  subtitle={`${accountLabel(acc)} · ${dayLabel(t.date)}`}
                  amount={t.amount}
                  internal={t.internal}
                  onPress={() => router.push(`/transacao/${encodeURIComponent(t.id)}`)}
                  onLongPress={() => confirmRemove(t)}
                />
              </View>
            );
          })
        )}
      </Card>

      <Modal visible={!!menuFor} transparent animationType="fade" onRequestClose={() => setMenuFor(null)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuFor(null)}>
          <Card style={styles.dialog}>
            <Text style={font.section}>{menuFor ? accountLabel(menuFor) : ""}</Text>
            {menuFor
              ? menuItems(menuFor).map((item) => (
                  <Pressable
                    key={item.label}
                    style={styles.menuItem}
                    onPress={() => {
                      setMenuFor(null);
                      item.run();
                    }}
                  >
                    <Ionicons name={item.icon} size={20} color={item.danger ? colors.expense : colors.text} />
                    <Text style={[font.body, item.danger && { color: colors.expense }]}>{item.label}</Text>
                  </Pressable>
                ))
              : null}
          </Card>
        </Pressable>
      </Modal>

      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={styles.backdrop}>
          <Card style={styles.dialog}>
            <Text style={font.section}>Ajustar saldo</Text>
            <Text style={font.caption}>
              Saldo atual de {editing ? accountLabel(editing) : ""}. Nao cria lancamento nem conta como entrada ou gasto.
            </Text>
            <TextInput
              value={balanceText}
              onChangeText={setBalanceText}
              placeholder="0,00 (use - para negativo)"
              placeholderTextColor={colors.textSubtle}
              keyboardType="numbers-and-punctuation"
              autoFocus
              style={styles.input}
            />
            <View style={styles.dialogActions}>
              <Pressable onPress={() => setEditing(null)} style={styles.dialogButton}>
                <Text style={[styles.dialogButtonText, { color: colors.textMuted }]}>Cancelar</Text>
              </Pressable>
              <Pressable onPress={saveBalance} style={styles.dialogButton}>
                <Text style={styles.dialogButtonText}>Salvar</Text>
              </Pressable>
            </View>
          </Card>
        </View>
      </Modal>
    </Screen>
  );
}

function ActionButton({ icon, label, color, filled, onPress }: {
  icon: IconName; label: string; color: string; filled?: boolean; onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        filled ? { backgroundColor: color } : { borderColor: color, borderWidth: 1.5 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons name={icon} size={20} color={filled ? "#fff" : color} />
      <Text style={[styles.actionText, { color: filled ? "#fff" : color }]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors, font) => ({
  account: { marginTop: spacing.md },
  accountTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  accountName: { fontSize: 16, fontWeight: "700", color: colors.text },
  accountHint: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  balanceLabel: { fontSize: 13, color: colors.textMuted, marginTop: spacing.lg },
  balance: { fontSize: 30, fontWeight: "700" },
  actions: { flexDirection: "row", gap: spacing.md, marginTop: spacing.lg },
  action: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: spacing.sm, paddingVertical: 12, borderRadius: radius.md,
  },
  actionText: { fontSize: 15, fontWeight: "700" },
  addAccount: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm,
    marginTop: spacing.md, paddingVertical: 12, borderRadius: radius.md,
    borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.border,
  },
  addAccountText: { color: colors.primary, fontWeight: "700", fontSize: 15 },
  tip: { fontSize: 12, color: colors.textSubtle, marginBottom: spacing.sm, marginTop: -4 },
  empty: { textAlign: "center", color: colors.textMuted, padding: spacing.xl },
  backdrop: { flex: 1, backgroundColor: "#0008", justifyContent: "center", padding: spacing.xl },
  dialog: { gap: spacing.md },
  menuItem: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  input: {
    backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: spacing.lg,
    paddingVertical: 12, fontSize: 18, color: colors.text, borderWidth: 1, borderColor: colors.border,
  },
  dialogActions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.lg },
  dialogButton: { paddingVertical: spacing.sm, paddingHorizontal: spacing.sm },
  dialogButtonText: { color: colors.primary, fontWeight: "700", fontSize: 15 },
}));
