import { categoryLabel, GROUPS, type GroupKey } from "@meus-gastos/shared";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useAccounts, useDeleteManual, usePatchTransaction, useSimilarCount, useTransaction } from "../../src/api/hooks";
import { ErrorState, Loading } from "../../src/components/states";
import { Card, Divider, IconBubble, Money } from "../../src/components/ui";
import { fullDate } from "../../src/format";
import { useMoney, usePrivacy } from "../../src/privacy";
import { accountColor, accountLabel, groupColor, groupIcon, groupLabel } from "../../src/present";
import { makeStyles, radius, readableOn, spacing, useColors, useFont } from "../../src/theme";

const GROUP_KEYS = Object.keys(GROUPS) as GroupKey[];

export default function TransacaoDetalhe() {
  const colors = useColors();
  const styles = useStyles();
  const font = useFont();
  const money = useMoney();
  const { hidden } = usePrivacy();
  const { id } = useLocalSearchParams<{ id: string }>();
  const tx = useTransaction(id);
  const accounts = useAccounts();
  const similar = useSimilarCount(id);
  const patch = usePatchTransaction();
  const remove = useDeleteManual();
  const router = useRouter();

  if (tx.error) return <ErrorState error={tx.error} onRetry={() => void tx.refetch()} />;
  if (!tx.data || !accounts.data) return <Loading />;
  const t = tx.data;
  const acc = accounts.data.find((a) => a.id === t.accountId);
  const others = Math.max((similar.data?.count ?? 1) - 1, 0);

  const save = (body: Parameters<typeof patch.mutate>[0]["patch"]) =>
    patch.mutate({ id: t.id, patch: body }, { onError: (e) => Alert.alert("Nao salvou", e.message) });

  const chooseGroup = (group: GroupKey) => {
    if (group === t.group) return;
    if (others === 0) return save({ group });
    Alert.alert(
      `Mudar para ${groupLabel(group)}`,
      `Existem mais ${others} ${others === 1 ? "transacao" : "transacoes"} com essa descricao. Aplicar a todas (inclusive as proximas)?`,
      [
        { text: "So esta", onPress: () => save({ group }) },
        { text: "Aplicar a todas", onPress: () => save({ group, applyToSimilar: true }) },
      ],
    );
  };

  const sourceText = {
    user: "escolhido por voce",
    rule: "pela sua regra para essa descricao",
    auto: t.category ? `automatico (Pluggy: ${categoryLabel(t.category)})` : "automatico (pela descricao)",
  }[t.groupSource];

  const confirmDelete = () =>
    Alert.alert("Apagar lancamento?", `${t.description} · ${money(t.amount)}`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Apagar",
        style: "destructive",
        onPress: () =>
          remove.mutate(t.id, {
            onSuccess: () => router.back(),
            onError: (e) => Alert.alert("Nao apagou", e.message),
          }),
      },
    ]);

  return (
    <>
      <Stack.Screen options={{ title: "Transacao" }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.header}>
          <IconBubble name={groupIcon(t.group)} color={t.internal ? colors.textSubtle : groupColor(t.group)} size={52} />
          <Text style={styles.title}>{t.description}</Text>
          {t.internal ? (
            <Text style={styles.internalAmount}>{money(t.amount, { signed: true })}</Text>
          ) : (
            <Money value={t.amount} size={28} weight="700" />
          )}
          <Text style={font.caption}>
            {[accountLabel(acc), fullDate(t.date), t.status === "PENDING" ? "pendente" : null].filter(Boolean).join(" · ")}
          </Text>
          {t.installment ? <Text style={font.caption}>Parcela {t.installment.number} de {t.installment.total}</Text> : null}
          {t.originalCurrency ? (
            <Text style={font.caption}>Valor original: {t.originalCurrency} {(hidden ? "••••" : Math.abs(t.originalAmount ?? 0).toFixed(2))}</Text>
          ) : null}
        </Card>

        <Card style={{ marginTop: spacing.lg }}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={font.body}>Movimentacao interna</Text>
              <Text style={font.caption}>Aplicacao, resgate, fatura ou transferencia entre suas contas. Nao conta como gasto nem entrada.</Text>
            </View>
            <Switch
              value={t.internal}
              onValueChange={(v) => save({ internal: v })}
              trackColor={{ true: colors.accent, false: colors.border }}
              thumbColor="#fff"
            />
          </View>
        </Card>

        <Text style={styles.label}>Categoria</Text>
        <Text style={styles.hint}>Atual: {groupLabel(t.group)} · {sourceText}</Text>
        <View style={styles.grid}>
          {GROUP_KEYS.map((g) => {
            const active = g === t.group;
            return (
              <Pressable
                key={g}
                onPress={() => chooseGroup(g)}
                style={[styles.groupItem, active && { borderColor: readableOn(groupColor(g), colors), backgroundColor: `${groupColor(g)}22` }]}
              >
                <IconBubble name={groupIcon(g)} color={groupColor(g)} size={34} />
                <Text style={[styles.groupText, active && { color: colors.text, fontWeight: "700" }]} numberOfLines={2}>
                  {groupLabel(g)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {t.groupSource === "user" ? (
          <>
            <Divider />
            <Pressable onPress={() => save({ group: null })} style={styles.reset}>
              <Text style={styles.resetText}>Voltar a categoria automatica</Text>
            </Pressable>
          </>
        ) : null}

        {t.source === "manual" ? (
          <>
            <Divider />
            <Pressable onPress={confirmDelete} style={styles.reset}>
              <Text style={[styles.resetText, { color: colors.expense }]}>Apagar lancamento</Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>
    </>
  );
}

const useStyles = makeStyles((colors, font) => ({
  content: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  header: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl },
  title: { fontSize: 17, fontWeight: "700", color: colors.text, textAlign: "center" },
  internalAmount: { fontSize: 28, fontWeight: "700", color: colors.textSubtle },
  switchRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  label: { fontSize: 13, fontWeight: "700", color: colors.textMuted, marginTop: spacing.xl },
  hint: { fontSize: 12, color: colors.textSubtle, marginTop: 2, marginBottom: spacing.md },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  groupItem: {
    width: "31.5%", alignItems: "center", gap: 6, paddingVertical: spacing.md, paddingHorizontal: 4,
    backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border,
  },
  groupText: { fontSize: 12, fontWeight: "600", color: colors.textMuted, textAlign: "center" },
  reset: { alignItems: "center", paddingVertical: spacing.lg },
  resetText: { color: colors.accent, fontWeight: "600" },
}));
