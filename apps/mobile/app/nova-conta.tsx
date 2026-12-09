import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useCreateAccount } from "../src/api/hooks";
import { Chip } from "../src/components/ui";
import { parseMoney } from "../src/format";
import { makeStyles, radius, spacing, useColors } from "../src/theme";

const SUGGESTIONS = ["Carteira", "Conta corrente", "Poupanca", "Cartao de credito", "Vale refeicao"];

export default function NovaConta() {
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const create = useCreateAccount();
  const [name, setName] = useState("");
  const [balanceText, setBalanceText] = useState("");
  const [negative, setNegative] = useState(false);

  const value = balanceText.trim() ? parseMoney(balanceText) : 0;
  const valid = name.trim().length > 0 && Number.isFinite(value) && !create.isPending;

  const save = () => {
    if (!valid) return;
    create.mutate(
      { name: name.trim(), openingBalance: negative ? -value : value },
      { onSuccess: () => router.back(), onError: (e) => Alert.alert("Nao salvou", e.message) },
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>Nome</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="Ex.: Carteira, Conta Itau"
        placeholderTextColor={colors.textSubtle}
        maxLength={40}
        autoFocus
        style={styles.input}
      />
      <View style={[styles.row, { marginTop: spacing.sm }]}>
        {SUGGESTIONS.map((s) => (
          <Chip key={s} label={s} active={name === s} onPress={() => setName(s)} />
        ))}
      </View>

      <Text style={styles.label}>Saldo de hoje</Text>
      <View style={styles.amountBox}>
        <Pressable onPress={() => setNegative(!negative)} hitSlop={8}>
          <Text style={[styles.currency, negative && { color: colors.expense }]}>{negative ? "- R$" : "R$"}</Text>
        </Pressable>
        <TextInput
          value={balanceText}
          onChangeText={setBalanceText}
          placeholder="0,00"
          placeholderTextColor={colors.textSubtle}
          keyboardType="decimal-pad"
          style={styles.amountInput}
        />
      </View>
      <Text style={styles.hint}>
        Quanto tem nessa conta agora. Nao conta como entrada. Toque em "R$" para deixar negativo (ex.: fatura de cartao a pagar).
      </Text>

      <Pressable
        onPress={save}
        disabled={!valid}
        style={({ pressed }) => [styles.save, (!valid || pressed) && { opacity: 0.5 }]}
      >
        <Text style={styles.saveText}>{create.isPending ? "Salvando..." : "Criar conta"}</Text>
      </Pressable>
    </ScrollView>
  );
}

const useStyles = makeStyles((colors, font) => ({
  content: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  label: { fontSize: 13, fontWeight: "700", color: colors.textMuted, marginTop: spacing.xl, marginBottom: spacing.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  input: {
    backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: spacing.lg,
    paddingVertical: 12, fontSize: 16, color: colors.text, borderWidth: 1, borderColor: colors.border,
  },
  amountBox: {
    flexDirection: "row", alignItems: "center", backgroundColor: colors.surface,
    borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.primary, paddingHorizontal: spacing.lg,
  },
  currency: { fontSize: 22, fontWeight: "600", color: colors.textMuted, marginRight: spacing.sm },
  amountInput: { flex: 1, fontSize: 30, fontWeight: "700", color: colors.text, paddingVertical: spacing.md },
  hint: { fontSize: 12, color: colors.textSubtle, marginTop: spacing.sm },
  save: { marginTop: spacing.xl * 1.5, paddingVertical: 16, borderRadius: radius.md, alignItems: "center", backgroundColor: colors.primarySolid },
  saveText: { color: "#fff", fontSize: 17, fontWeight: "700" },
}));
