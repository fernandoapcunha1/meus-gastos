import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useMoney } from "../privacy";
import { makeStyles, radius, readableOn, spacing, useColors, useFont } from "../theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const styles = useStyles();
  const font = useFont();
  return (
    <View style={styles.sectionHeader}>
      <Text style={font.section}>{title}</Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Valor em reais: vermelho se saida, verde se entrada (quando `colored`). */
export function Money({ value, size = 15, colored = true, signed = true, weight = "600" }: {
  value: number; size?: number; colored?: boolean; signed?: boolean; weight?: "400" | "600" | "700";
}) {
  const colors = useColors();
  const money = useMoney();
  const color = !colored ? colors.text : value < 0 ? colors.expense : value > 0 ? colors.income : colors.text;
  return <Text style={{ fontSize: size, fontWeight: weight, color }}>{money(value, { signed })}</Text>;
}

export function IconBubble({ name, color: base, size = 40 }: { name: IconName; color: string; size?: number }) {
  const styles = useStyles();
  const color = readableOn(base, useColors());
  return (
    <View style={[styles.bubble, { width: size, height: size, borderRadius: size / 2.6, backgroundColor: `${color}22` }]}>
      <Ionicons name={name} size={size * 0.5} color={color} />
    </View>
  );
}

export function TransactionRow({ icon, iconColor, title, subtitle, amount, badge, onPress, onLongPress, internal }: {
  icon: IconName; iconColor: string; title: string; subtitle?: string; amount: number;
  badge?: string; onPress?: () => void; onLongPress?: () => void;
  /** Movimentacao interna (aplicacao, resgate, fatura): cinza e sem cor de gasto/receita. */
  internal?: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  const font = useFont();
  const money = useMoney();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.row, pressed && (onPress || onLongPress) && { opacity: 0.6 }]}
    >
      <IconBubble name={icon} color={internal ? colors.textSubtle : iconColor} />
      <View style={styles.rowText}>
        <Text style={font.body} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={font.caption} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      <View style={styles.rowRight}>
        {internal ? (
          <Text style={styles.internalAmount}>{money(amount, { signed: true })}</Text>
        ) : (
          <Money value={amount} />
        )}
        {internal ? <Text style={styles.internalBadge}>interno</Text> : null}
        {badge ? <Text style={styles.badge}>{badge}</Text> : null}
      </View>
    </Pressable>
  );
}

export function Chip({ label, active, onPress, color: tint }: {
  label: string; active: boolean; onPress: () => void; color?: string;
}) {
  const styles = useStyles();
  const colors = useColors();
  const color = tint ?? colors.primarySolid;
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && { backgroundColor: color, borderColor: color }]}>
      <Text style={[styles.chipText, active && { color: "#fff" }]}>{label}</Text>
    </Pressable>
  );
}

/** Seletor segmentado: "Automatico | Claro | Escuro". */
export function Segmented<K extends string>({ options, value, onChange }: {
  options: { key: K; label: string }[]; value: K; onChange: (k: K) => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.segment}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            style={[styles.segmentItem, active && { backgroundColor: colors.surface }]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.segmentText, active && { color: colors.text }]} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Divider() {
  const styles = useStyles();
  return <View style={styles.divider} />;
}

const useStyles = makeStyles((colors, font) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  sectionAction: { color: colors.accent, fontWeight: "600", fontSize: 14 },
  bubble: { alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.md, gap: spacing.md },
  rowText: { flex: 1, gap: 2 },
  rowRight: { alignItems: "flex-end", gap: 2 },
  badge: { fontSize: 11, fontWeight: "600", color: colors.pending },
  internalAmount: { fontSize: 15, fontWeight: "600", color: colors.textSubtle },
  internalBadge: { fontSize: 11, fontWeight: "600", color: colors.textSubtle },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textMuted },
  segment: { flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 3 },
  segmentItem: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: radius.md - 3 },
  segmentText: { fontSize: 13, fontWeight: "600", color: colors.textMuted },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 52 },
}));
