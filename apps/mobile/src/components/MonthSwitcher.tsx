import Ionicons from "@expo/vector-icons/Ionicons";
import { addMonths } from "@meus-gastos/core";
import { Pressable, Text, View } from "react-native";
import { monthKeyLabel } from "../format";
import { makeStyles, spacing, useColors } from "../theme";

/** Navegacao entre meses (‹ Dezembro 2026 ›). Tocar no nome volta ao mes atual. */
export function MonthSwitcher({ month, current, onChange }: { month: string; current: string; onChange: (m: string) => void }) {
  const c = useColors();
  const s = useStyles();
  return (
    <View style={s.wrap}>
      <Pressable onPress={() => onChange(addMonths(month, -1))} hitSlop={12} style={s.arrow} accessibilityLabel="Mês anterior">
        <Ionicons name="chevron-back" size={20} color={c.primary} />
      </Pressable>
      <Pressable onPress={() => onChange(current)} disabled={month === current} style={{ alignItems: "center" }}>
        <Text style={s.label}>{monthKeyLabel(month)}</Text>
        {month !== current ? <Text style={s.hint}>toque para voltar a este mês</Text> : null}
      </Pressable>
      <Pressable
        onPress={() => onChange(addMonths(month, 1))}
        disabled={month >= current}
        hitSlop={12}
        style={[s.arrow, month >= current && { opacity: 0.3 }]}
        accessibilityLabel="Próximo mês"
      >
        <Ionicons name="chevron-forward" size={20} color={c.primary} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  wrap: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: c.surface,
    borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 6, marginTop: spacing.md,
    borderWidth: 1, borderColor: c.border,
  },
  arrow: { padding: 6, borderRadius: 999, backgroundColor: c.primarySoft },
  label: { fontSize: 16, fontWeight: "800", color: c.text },
  hint: { fontSize: 11, color: c.textSubtle },
}));
