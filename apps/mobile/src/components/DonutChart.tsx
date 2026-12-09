import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G } from "react-native-svg";
import { makeStyles, spacing } from "../theme";

export type Slice = { key: string; label: string; value: number; color: string };

const OTHER_COLOR = "#9aa7ab";

/**
 * As 5 maiores fatias + "Outras" (em cinza). Cada fatia vem com a cor da propria categoria,
 * nunca pela posicao: "Mercado" e sempre verde em qualquer grafico.
 */
export function toSlices(items: Slice[], max = 5): Slice[] {
  const sorted = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  if (sorted.length <= max + 1) return sorted;
  const top = sorted.slice(0, max);
  const rest = sorted.slice(max).reduce((sum, i) => sum + i.value, 0);
  return [...top, { key: "__outras", label: "Outras", value: rest, color: OTHER_COLOR }];
}

const SIZE = 168;
const STROKE = 26;
const R = (SIZE - STROKE) / 2;
const CIRC = 2 * Math.PI * R;
const GAP = 2;

/** Rosca com legenda; tocar numa fatia ou linha mostra o valor no centro. */
export function DonutChart({ slices, format }: { slices: Slice[]; format: (v: number) => string }) {
  const styles = useStyles();
  const [selected, setSelected] = useState<string | null>(null);
  const total = slices.reduce((s, x) => s + x.value, 0);
  if (total <= 0) return null;
  const sel = slices.find((s) => s.key === selected);
  const toggle = (key: string) => setSelected((k) => (k === key ? null : key));
  const pct = (v: number) => `${Math.round((v / total) * 100)}%`;

  let offset = 0;
  return (
    <View style={styles.wrap}>
      <View style={styles.chart}>
        <Svg width={SIZE} height={SIZE}>
          <G rotation={-90} origin={`${SIZE / 2}, ${SIZE / 2}`}>
            {slices.map((s) => {
              const len = (s.value / total) * CIRC;
              const visible = slices.length > 1 ? Math.max(len - GAP, 0.5) : len;
              const el = (
                <Circle
                  key={s.key}
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={R}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={sel?.key === s.key ? STROKE + 6 : STROKE}
                  strokeOpacity={sel && sel.key !== s.key ? 0.35 : 1}
                  strokeDasharray={`${visible} ${CIRC - visible}`}
                  strokeDashoffset={-offset}
                  onPress={() => toggle(s.key)}
                />
              );
              offset += len;
              return el;
            })}
          </G>
        </Svg>
        <View style={styles.center} pointerEvents="none">
          <Text style={styles.centerLabel} numberOfLines={1}>{sel ? sel.label : "Total"}</Text>
          <Text style={styles.centerValue} numberOfLines={1} adjustsFontSizeToFit>{format(sel ? sel.value : total)}</Text>
          {sel ? <Text style={styles.centerLabel}>{pct(sel.value)}</Text> : null}
        </View>
      </View>

      <View style={styles.legend}>
        {slices.map((s) => (
          <Pressable
            key={s.key}
            onPress={() => toggle(s.key)}
            style={[styles.row, sel && sel.key !== s.key && { opacity: 0.45 }]}
            hitSlop={4}
          >
            <View style={[styles.swatch, { backgroundColor: s.color }]} />
            <Text style={styles.label} numberOfLines={1}>{s.label}</Text>
            <Text style={styles.pct}>{pct(s.value)}</Text>
            <Text style={styles.value}>{format(s.value)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors, font) => ({
  wrap: { gap: spacing.lg },
  chart: { alignSelf: "center", width: SIZE, height: SIZE },
  center: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: STROKE + 8 },
  centerLabel: { fontSize: 12, color: colors.textMuted, fontWeight: "600" },
  centerValue: { fontSize: 17, color: colors.text, fontWeight: "700" },
  legend: { gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  label: { flex: 1, fontSize: 14, color: colors.text },
  pct: { width: 40, textAlign: "right", fontSize: 13, color: colors.textMuted },
  value: { minWidth: 92, textAlign: "right", fontSize: 14, fontWeight: "600", color: colors.text },
}));
