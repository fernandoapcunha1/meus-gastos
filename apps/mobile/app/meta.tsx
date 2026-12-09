import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSavings, useSetGoal } from "../src/api/hooks";
import { money, parseMoney } from "../src/format";
import { makeStyles, radius, spacing } from "../src/theme";

export default function EditarMeta() {
  const styles = useStyles();
  const router = useRouter();
  const savings = useSavings(12);
  const setGoal = useSetGoal();
  const current = savings.data?.at(-1)?.goal;
  const [text, setText] = useState("");

  useEffect(() => {
    if (current != null && text === "") setText(current.toFixed(2).replace(".", ","));
  }, [current]);

  const value = parseMoney(text);
  const valid = Number.isFinite(value) && value >= 0 && !setGoal.isPending;

  const save = () =>
    setGoal.mutate(Math.round(value * 100) / 100, {
      onSuccess: () => router.back(),
      onError: (e) => Alert.alert("Nao salvou", e.message),
    });

  return (
    <View style={styles.content}>
      <Text style={styles.label}>Quanto voce quer guardar por mes?</Text>
      <View style={styles.amountBox}>
        <Text style={styles.currency}>R$</Text>
        <TextInput
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          autoFocus
          selectTextOnFocus
          style={styles.amountInput}
        />
      </View>
      <View style={styles.quick}>
        {[1000, 2000, 3000, 5000].map((v) => (
          <Pressable key={v} onPress={() => setText(`${v},00`)} style={styles.chip}>
            <Text style={styles.chipText}>{money(v)}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.hint}>A meta vale para todos os meses, inclusive para comparar o historico.</Text>
      <Pressable onPress={save} disabled={!valid} style={[styles.save, !valid && { opacity: 0.5 }]}>
        <Text style={styles.saveText}>{setGoal.isPending ? "Salvando..." : "Salvar meta"}</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((colors, font) => ({
  content: { padding: spacing.lg },
  label: { fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: spacing.md },
  amountBox: {
    flexDirection: "row", alignItems: "center", backgroundColor: colors.surface,
    borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.primary, paddingHorizontal: spacing.lg,
  },
  currency: { fontSize: 22, fontWeight: "600", color: colors.textMuted, marginRight: spacing.sm },
  amountInput: { flex: 1, fontSize: 30, fontWeight: "700", color: colors.text, paddingVertical: spacing.md },
  quick: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.md },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textMuted },
  hint: { fontSize: 12, color: colors.textSubtle, marginTop: spacing.lg },
  save: { marginTop: spacing.xl, backgroundColor: colors.primarySolid, paddingVertical: 16, borderRadius: radius.md, alignItems: "center" },
  saveText: { color: "#fff", fontSize: 17, fontWeight: "700" },
}));
