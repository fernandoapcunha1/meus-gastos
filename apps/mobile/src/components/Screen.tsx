import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { usePrivacy } from "../privacy";
import { makeStyles, spacing, useColors, useFont } from "../theme";

/** Tela padrao: area segura, titulo e conteudo rolavel. */
export function Screen({ title, subtitle, right, children, scroll = true, refreshing, onRefresh }: {
  title: string; subtitle?: string; right?: ReactNode; children: ReactNode; scroll?: boolean;
  /** Puxar para atualizar. */
  refreshing?: boolean; onRefresh?: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const font = useFont();
  const { hidden, toggle } = usePrivacy();
  const header = (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        <Text style={font.title}>{title}</Text>
      </View>
      <View style={styles.actions}>
        {right}
        <Pressable onPress={toggle} hitSlop={10} accessibilityLabel={hidden ? "Mostrar valores" : "Ocultar valores"}>
          <Ionicons name={hidden ? "eye-off-outline" : "eye-outline"} size={22} color={colors.textMuted} />
        </Pressable>
      </View>
    </View>
  );
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            onRefresh ? (
              <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
            ) : undefined
          }
        >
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

const useStyles = makeStyles((colors, font) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl * 2 },
  header: { flexDirection: "row", alignItems: "flex-end", paddingTop: spacing.md, paddingBottom: spacing.sm },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing.lg, paddingBottom: 4 },
  subtitle: { fontSize: 13, fontWeight: "700", letterSpacing: 1, color: colors.primary, textTransform: "uppercase" },
}));
