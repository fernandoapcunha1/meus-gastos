import { GROUPS, normalizeDescription, type GroupKey } from "@meus-gastos/shared";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useAccounts, useCreateManual, useManualDescriptions } from "../src/api/hooks";
import { Loading } from "../src/components/states";
import { Chip } from "../src/components/ui";
import { useData } from "../src/data/store";
import { parseMoney, shortDate } from "../src/format";
import { accountColor, accountLabel, groupLabel, VALE_IDS } from "../src/present";
import { makeStyles, radius, spacing, useColors } from "../src/theme";

type Kind = "credit" | "expense";

const GROUP_KEYS = Object.keys(GROUPS) as GroupKey[];

/** yyyy-mm-dd no fuso do celular. */
function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Atalhos de data: hoje e os ultimos dias. */
function dateOptions(): { label: string; date: string }[] {
  return [0, 1, 2, 3, 4].map((n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    const date = localDate(d);
    return { label: n === 0 ? "Hoje" : n === 1 ? "Ontem" : shortDate(`${date}T12:00:00`), date };
  });
}

/** "25/12/2026" ou "25/12" (ano atual) -> "2026-12-25". Invalido -> undefined. */
function parseDate(text: string): string | undefined {
  const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(text.trim());
  if (!m) return undefined;
  const year = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : new Date().getFullYear();
  const d = new Date(year, Number(m[2]) - 1, Number(m[1]));
  if (d.getDate() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1) return undefined;
  return localDate(d);
}

/** Sugestoes de descricao quando ainda nao ha historico. */
const STARTERS: Record<string, Record<Kind, string[]>> = {
  [VALE_IDS.refeicao]: { expense: ["Almoco", "Lanche", "Padaria", "Cafe"], credit: ["Beneficio recebido"] },
  [VALE_IDS.alimentacao]: { expense: ["Supermercado", "Feira", "Acougue", "Hortifruti"], credit: ["Beneficio recebido"] },
  default: {
    expense: ["Mercado", "Almoco", "Uber", "Farmacia", "Aluguel", "Ifood"],
    credit: ["Salario", "Reembolso", "Venda", "Rendimento"],
  },
};

export default function NovoLancamento() {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const { svc } = useData();
  const create = useCreateManual();
  const accounts = useAccounts();
  const history = useManualDescriptions();
  const params = useLocalSearchParams<{ accountId?: string; kind?: Kind }>();

  const [kind, setKind] = useState<Kind>(params.kind === "credit" ? "credit" : "expense");
  const [chosenAccount, setAccountId] = useState<string | undefined>(params.accountId);
  const [amountText, setAmountText] = useState("");
  const [description, setDescription] = useState("");
  const [pickedGroup, setPickedGroup] = useState<GroupKey | null>(null);
  const dates = dateOptions();
  const [date, setDate] = useState(dates[0].date);
  const [otherDate, setOtherDate] = useState<string | null>(null);

  const manual = accounts.data?.filter((a) => a.source === "manual") ?? [];
  const accountId = manual.some((a) => a.id === chosenAccount) ? chosenAccount : manual[0]?.id;
  const account = manual.find((a) => a.id === accountId);
  const color = accountColor(account);

  const desc = description.trim();
  const suggested = useMemo(
    () => svc.suggestGroup(desc, kind, accountId),
    [svc, desc, kind, accountId],
  );
  const group = pickedGroup ?? suggested;

  const descSuggestions = useMemo(() => {
    const q = normalizeDescription(desc);
    const pool = history.data?.length ? history.data : (STARTERS[accountId ?? ""] ?? STARTERS.default)[kind];
    return pool
      .filter((d) => d !== desc && (!q || normalizeDescription(d).includes(q)))
      .slice(0, 6);
  }, [history.data, desc, accountId, kind]);

  const finalDate = otherDate !== null ? parseDate(otherDate) : date;
  const amount = parseMoney(amountText);
  const valid = !!accountId && Number.isFinite(amount) && amount > 0 && !!finalDate && !create.isPending;

  if (!accounts.data) return <Loading />;
  if (manual.length === 0) {
    return (
      <View style={styles.content}>
        <Text style={styles.emptyText}>Para lancar, crie primeiro uma conta (ex.: Carteira).</Text>
        <Pressable onPress={() => router.replace("/nova-conta")} style={[styles.save, { backgroundColor: colors.primarySolid }]}>
          <Text style={styles.saveText}>Criar conta</Text>
        </Pressable>
      </View>
    );
  }

  const save = () => {
    if (!valid || !accountId || !finalDate) return;
    create.mutate(
      {
        accountId,
        kind,
        amount: Math.round(amount * 100) / 100,
        date: finalDate,
        description: desc || (kind === "credit" ? "Entrada" : "Gasto"),
        group,
      },
      {
        onSuccess: () => router.back(),
        onError: (e) => Alert.alert("Nao salvou", e.message),
      },
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.segment}>
          {(["expense", "credit"] as const).map((k) => (
            <Pressable
              key={k}
              onPress={() => setKind(k)}
              style={[styles.segmentItem, kind === k && { backgroundColor: colors.surface }]}
            >
              <Text style={[styles.segmentText, kind === k && { color: colors.text }]}>
                {k === "expense" ? "Gastei" : "Recebi"}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Conta</Text>
        <View style={styles.row}>
          {manual.map((a) => (
            <Chip key={a.id} label={accountLabel(a)} active={a.id === accountId} color={accountColor(a)} onPress={() => setAccountId(a.id)} />
          ))}
        </View>

        <Text style={styles.label}>Valor</Text>
        <View style={[styles.amountBox, { borderColor: color }]}>
          <Text style={styles.currency}>R$</Text>
          <TextInput
            value={amountText}
            onChangeText={setAmountText}
            placeholder="0,00"
            placeholderTextColor={colors.textSubtle}
            keyboardType="decimal-pad"
            autoFocus
            style={styles.amountInput}
          />
        </View>

        <Text style={styles.label}>Descricao</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder={kind === "credit" ? "Ex.: Salario" : "Ex.: Almoco"}
          placeholderTextColor={colors.textSubtle}
          maxLength={200}
          style={styles.input}
        />
        {descSuggestions.length > 0 ? (
          <View style={[styles.row, { marginTop: spacing.sm }]}>
            {descSuggestions.map((q) => (
              <Chip key={q} label={q} active={false} onPress={() => setDescription(q)} />
            ))}
          </View>
        ) : null}

        <Text style={styles.label}>Categoria</Text>
        <Text style={styles.hint}>
          {pickedGroup && pickedGroup !== suggested && normalizeDescription(desc)
            ? `O app vai lembrar: "${desc}" passa a ir para ${groupLabel(pickedGroup)}.`
            : `Sugerida: ${groupLabel(suggested)}. Toque em outra para trocar.`}
        </Text>
        <View style={styles.row}>
          {GROUP_KEYS.map((g) => (
            <Chip key={g} label={groupLabel(g)} active={g === group} onPress={() => setPickedGroup(g === suggested ? null : g)} />
          ))}
        </View>
        {group === "investimentos" ? (
          <Text style={styles.hint}>Investimentos conta como dinheiro guardado na meta, nao como gasto.</Text>
        ) : null}

        <Text style={styles.label}>Data</Text>
        <View style={styles.row}>
          {dates.map((d) => (
            <Chip
              key={d.date}
              label={d.label}
              active={otherDate === null && d.date === date}
              onPress={() => {
                setOtherDate(null);
                setDate(d.date);
              }}
            />
          ))}
          <Chip label="Outra" active={otherDate !== null} onPress={() => setOtherDate(otherDate ?? "")} />
        </View>
        {otherDate !== null ? (
          <TextInput
            value={otherDate}
            onChangeText={setOtherDate}
            placeholder="dd/mm/aaaa"
            placeholderTextColor={colors.textSubtle}
            keyboardType="numbers-and-punctuation"
            style={[styles.input, { marginTop: spacing.sm }, otherDate && !finalDate ? { borderColor: colors.expense } : null]}
          />
        ) : null}

        <Pressable
          onPress={save}
          disabled={!valid}
          style={({ pressed }) => [styles.save, { backgroundColor: color }, (!valid || pressed) && { opacity: 0.5 }]}
        >
          <Text style={styles.saveText}>{create.isPending ? "Salvando..." : "Salvar"}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors, font) => ({
  content: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  segment: { flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 4 },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: radius.sm, alignItems: "center" },
  segmentText: { fontSize: 15, fontWeight: "700", color: colors.textMuted },
  label: { fontSize: 13, fontWeight: "700", color: colors.textMuted, marginTop: spacing.xl, marginBottom: spacing.sm },
  hint: { fontSize: 12, color: colors.textSubtle, marginBottom: spacing.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  amountBox: {
    flexDirection: "row", alignItems: "center", backgroundColor: colors.surface,
    borderRadius: radius.md, borderWidth: 1.5, paddingHorizontal: spacing.lg,
  },
  currency: { fontSize: 22, fontWeight: "600", color: colors.textMuted, marginRight: spacing.sm },
  amountInput: { flex: 1, fontSize: 30, fontWeight: "700", color: colors.text, paddingVertical: spacing.md },
  input: {
    backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: spacing.lg,
    paddingVertical: 12, fontSize: 16, color: colors.text, borderWidth: 1, borderColor: colors.border,
  },
  save: { marginTop: spacing.xl * 1.5, paddingVertical: 16, borderRadius: radius.md, alignItems: "center" },
  saveText: { color: "#fff", fontSize: 17, fontWeight: "700" },
  emptyText: { fontSize: 15, color: colors.textMuted, textAlign: "center", marginTop: spacing.xl },
}));
