import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing } from "../theme";

export function Loading({ label = "Carregando..." }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} />
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : "Algo deu errado.";
  return (
    <View style={styles.center}>
      <Text style={styles.title}>Nao foi possivel carregar</Text>
      <Text style={styles.text}>{message}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} style={styles.button}>
          <Text style={styles.buttonText}>Tentar de novo</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.sm, marginTop: spacing.xl },
  title: { fontSize: 16, fontWeight: "700", color: colors.text },
  text: { fontSize: 14, color: colors.textMuted, textAlign: "center" },
  button: { marginTop: spacing.md, backgroundColor: colors.primary, paddingHorizontal: spacing.xl, paddingVertical: 10, borderRadius: radius.md },
  buttonText: { color: "#fff", fontWeight: "700" },
});
