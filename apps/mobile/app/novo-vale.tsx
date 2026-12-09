import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Chip } from "../src/components/ui";
import { benefits, useVales, type BenefitId } from "../src/data/vales";
import { parseMoney, shortDate } from "../src/format";
import { colors, radius, spacing } from "../src/theme";

type Kind = "credit" | "expense";

/** Atalhos de data: hoje e os ultimos dias (o beneficio cai no ultimo ou penultimo dia do mes). */
function dateOptions(): { label: string; iso: string }[] {
  return [0, 1, 2, 3, 4].map((n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    d.setHours(12, 0, 0, 0);
    const iso = d.toISOString();
    return { label: n === 0 ? "Hoje" : n === 1 ? "Ontem" : shortDate(iso), iso };
  });
}

const QUICK_EXPENSES: Record<BenefitId, string[]> = {
  refeicao: ["Almoco", "Lanche", "Padaria", "Cafe"],
  alimentacao: ["Supermercado", "Feira", "Acougue", "Hortifruti"],
};

export default function NovoVale() {
  const router = useRouter();
  const vales = useVales();
  const params = useLocalSearchParams<{ benefitId?: BenefitId; kind?: Kind }>();

  const [kind, setKind] = useState<Kind>(params.kind ?? "expense");
  const [benefitId, setBenefitId] = useState<BenefitId>(params.benefitId ?? "refeicao");
  const [amountText, setAmountText] = useState("");
  const [description, setDescription] = useState("");
  const dates = dateOptions();
  const [date, setDate] = useState(dates[0].iso);

  const benefit = benefits.find((b) => b.id === benefitId)!;
  const amount = parseMoney(amountText);
  const valid = Number.isFinite(amount) && amount > 0;

  const save = () => {
    if (!valid) return;
    vales.add({
      benefitId,
      kind,
      amount: Math.round(amount * 100) / 100,
      date,
      description: description.trim() || (kind === "credit" ? "Beneficio recebido" : "Gasto"),
    });
    router.back();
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
          {benefits.map((b) => (
            <Chip key={b.id} label={b.name.replace("Alelo ", "")} active={b.id === benefitId} color={b.color} onPress={() => setBenefitId(b.id)} />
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
            <Chip key={d.iso} label={d.label} active={d.iso === date} onPress={() => setDate(d.iso)} />
          ))}
        </View>

        <Pressable
          onPress={save}
          disabled={!valid}
          style={({ pressed }) => [styles.save, { backgroundColor: benefit.color }, (!valid || pressed) && { opacity: 0.5 }]}
        >
          <Text style={styles.saveText}>Salvar</Text>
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
