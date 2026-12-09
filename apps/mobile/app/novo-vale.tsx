import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useCreateManual } from "../src/api/hooks";
import { Chip } from "../src/components/ui";
import { parseMoney, shortDate } from "../src/format";
import { VALE_IDS } from "../src/present";
import { colors, radius, spacing } from "../src/theme";

type Kind = "credit" | "expense";

type ValeId = (typeof VALE_IDS)[keyof typeof VALE_IDS];

const VALES: { id: ValeId; label: string; color: string }[] = [
  { id: VALE_IDS.refeicao, label: "Refeicao", color: colors.refeicao },
  { id: VALE_IDS.alimentacao, label: "Alimentacao", color: colors.alimentacao },
];

/** yyyy-mm-dd no fuso do celular. */
function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Atalhos de data: hoje e os ultimos dias (o beneficio cai no ultimo ou penultimo dia do mes). */
function dateOptions(): { label: string; date: string }[] {
  return [0, 1, 2, 3, 4].map((n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    const date = localDate(d);
    return { label: n === 0 ? "Hoje" : n === 1 ? "Ontem" : shortDate(`${date}T12:00:00`), date };
  });
}

const QUICK_EXPENSES: Record<ValeId, string[]> = {
  [VALE_IDS.refeicao]: ["Almoco", "Lanche", "Padaria", "Cafe"],
  [VALE_IDS.alimentacao]: ["Supermercado", "Feira", "Acougue", "Hortifruti"],
};

export default function NovoVale() {
  const router = useRouter();
  const create = useCreateManual();
  const params = useLocalSearchParams<{ accountId?: ValeId; kind?: Kind }>();

  const [kind, setKind] = useState<Kind>(params.kind ?? "expense");
  const [benefitId, setBenefitId] = useState<ValeId>(params.accountId ?? VALE_IDS.refeicao);
  const [amountText, setAmountText] = useState("");
  const [description, setDescription] = useState("");
  const dates = dateOptions();
  const [date, setDate] = useState(dates[0].date);

  const benefit = VALES.find((b) => b.id === benefitId)!;
  const amount = parseMoney(amountText);
  const valid = Number.isFinite(amount) && amount > 0 && !create.isPending;

  const save = () => {
    if (!valid) return;
    create.mutate(
      {
        accountId: benefitId,
        kind,
        amount: Math.round(amount * 100) / 100,
        date,
        description: description.trim() || (kind === "credit" ? "Beneficio recebido" : "Gasto"),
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

        <Text style={styles.label}>Vale</Text>
        <View style={styles.row}>
          {VALES.map((b) => (
            <Chip key={b.id} label={b.label} active={b.id === benefitId} color={b.color} onPress={() => setBenefitId(b.id)} />
          ))}
        </View>

        <Text style={styles.label}>Valor</Text>
        <View style={[styles.amountBox, { borderColor: benefit.color }]}>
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
          placeholder={kind === "credit" ? "Beneficio recebido" : "Ex.: Almoco"}
          placeholderTextColor={colors.textSubtle}
          style={styles.input}
        />
        {kind === "expense" ? (
          <View style={[styles.row, { marginTop: spacing.sm }]}>
            {QUICK_EXPENSES[benefitId].map((q) => (
              <Chip key={q} label={q} active={description === q} onPress={() => setDescription(q)} />
            ))}
          </View>
        ) : null}

        <Text style={styles.label}>Data</Text>
        <View style={styles.row}>
          {dates.map((d) => (
            <Chip key={d.date} label={d.label} active={d.date === date} onPress={() => setDate(d.date)} />
          ))}
        </View>

        <Pressable
          onPress={save}
          disabled={!valid}
          style={({ pressed }) => [styles.save, { backgroundColor: benefit.color }, (!valid || pressed) && { opacity: 0.5 }]}
        >
          <Text style={styles.saveText}>{create.isPending ? "Salvando..." : "Salvar"}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  segment: { flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 4 },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: radius.sm, alignItems: "center" },
  segmentText: { fontSize: 15, fontWeight: "700", color: colors.textMuted },
  label: { fontSize: 13, fontWeight: "700", color: colors.textMuted, marginTop: spacing.xl, marginBottom: spacing.sm },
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
});
