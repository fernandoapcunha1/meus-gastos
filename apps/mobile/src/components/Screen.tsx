import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, font, spacing } from "../theme";

/** Tela padrao: area segura, titulo e conteudo rolavel. */
export function Screen({ title, subtitle, right, children, scroll = true }: {
  title: string; subtitle?: string; right?: ReactNode; children: ReactNode; scroll?: boolean;
}) {
  const header = (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        <Text style={font.title}>{title}</Text>
      </View>
      {right}
    </View>
  );
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {header}
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1 }]}>
          {header}
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl * 2 },
  header: { flexDirection: "row", alignItems: "flex-end", paddingTop: spacing.md, paddingBottom: spacing.sm },
  subtitle: { fontSize: 13, fontWeight: "700", letterSpacing: 1, color: colors.primary, textTransform: "uppercase" },
});
