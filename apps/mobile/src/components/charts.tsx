/**
 * Graficos em SVG (react-native-svg), sem biblioteca extra. Regras seguidas:
 * - series de entrada/gasto em azul/laranja (validadas para daltonismo), texto sempre na cor de texto;
 * - marcas finas, cantos de 4px so na ponta, folga entre barras, grade discreta;
 * - legenda quando ha 2+ series e toque em qualquer marca mostra o valor (equivale ao hover);
 * - largura medida com onLayout e desenho em pixels: com "100%" o Android mede errado.
 * Com os valores ocultos (olho), os eixos tambem somem.
 */
import { useState } from "react";
import { Pressable, Text, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { compact, monthKeyLabel, monthShort, percent } from "../format";
import { useMoney, usePrivacy } from "../privacy";
import { makeStyles, spacing, useColors } from "../theme";
import { fitFont } from "./fit";

function useWidth(initial = 300) {
  const [width, setWidth] = useState(initial);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.max(120, Math.round(e.nativeEvent.layout.width)));
  return { width, onLayout };
}

/** Escala "bonita" para o eixo: maximo arredondado. */
function niceMax(max: number): number {
  if (max <= 0) return 100;
  const pow = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * pow >= max) ?? 10;
  return step * pow;
}

/** Barra com cantos arredondados so no topo, apoiada na base. */
function barPath(x: number, y: number, w: number, h: number, r = 4): string {
  if (h <= 0) return "";
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}

export function Legend({ items }: { items: { color: string; label: string }[] }) {
  const s = useStyles();
  return (
    <View style={s.legend}>
      {items.map((i) => (
        <View key={i.label} style={s.legendItem}>
          <View style={[s.swatch, { backgroundColor: i.color }]} />
          <Text style={s.legendText}>{i.label}</Text>
        </View>
      ))}
    </View>
  );
}

/* ------------------------------ Entradas x gastos ----------------------------- */

export function MonthBars({ data, height = 170 }: {
  data: { month: string; income: number; expenses: number }[]; height?: number;
}) {
  const c = useColors();
  const s = useStyles();
  const money = useMoney();
  const { hidden } = usePrivacy();
  const { width, onLayout } = useWidth();
  const [sel, setSel] = useState<string | undefined>(data[data.length - 1]?.month);
  const axisW = hidden ? 8 : 40;
  const top = 8;
  const bottom = 22;
  const plotH = height - top - bottom;
  const max = niceMax(Math.max(...data.map((d) => Math.max(d.income, d.expenses)), 0));
  const groupW = (width - axisW) / Math.max(data.length, 1);
  const barW = Math.max(3, Math.min(16, (groupW - 14) / 2));
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const selected = data.find((d) => d.month === sel);

  return (
    <View>
      <View style={s.tooltipRow}>
        <Text style={s.tooltipTitle}>{selected ? monthKeyLabel(selected.month) : ""}</Text>
        {selected ? (
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <Text style={[s.tooltipValue, { color: c.chartIncome }]}>↑ {money(selected.income)}</Text>
            <Text style={[s.tooltipValue, { color: c.chartExpense }]}>↓ {money(selected.expenses)}</Text>
          </View>
        ) : null}
      </View>
      <View onLayout={onLayout}>
        <Svg width={width} height={height}>
          {[0, 0.5, 1].map((f) => (
            <G key={f}>
              <Line x1={axisW} x2={width} y1={y(max * f)} y2={y(max * f)} stroke={c.gridLine} strokeWidth={1} />
              {hidden ? null : (
                <SvgText x={axisW - 6} y={y(max * f) + 4} fontSize={10} fill={c.textSubtle} textAnchor="end">
                  {compact(max * f)}
                </SvgText>
              )}
            </G>
          ))}
          {data.map((d, i) => {
            const gx = axisW + i * groupW;
            const cx = gx + groupW / 2;
            const active = d.month === sel;
            const dim = sel && !active ? 0.45 : 1;
            return (
              <G key={d.month} onPress={() => setSel(d.month)}>
                <Rect x={gx} y={0} width={groupW} height={height} fill="transparent" />
                {active ? <Rect x={gx + 3} y={top - 4} width={groupW - 6} height={plotH + 8} rx={8} fill={c.surfaceMuted} /> : null}
                <Path d={barPath(cx - barW - 1, y(d.income), barW, top + plotH - y(d.income))} fill={c.chartIncome} opacity={dim} />
                <Path d={barPath(cx + 1, y(d.expenses), barW, top + plotH - y(d.expenses))} fill={c.chartExpense} opacity={dim} />
                <SvgText x={cx} y={height - 6} fontSize={11} fill={active ? c.text : c.textSubtle} fontWeight={active ? "bold" : "normal"} textAnchor="middle">
                  {monthShort(d.month)}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      </View>
      <Legend items={[{ color: c.chartIncome, label: "Entradas" }, { color: c.chartExpense, label: "Gastos" }]} />
    </View>
  );
}

/* --------------------------------- Rosca ------------------------------------ */

export type Slice = { key: string; label: string; value: number; color: string };

const OTHER_COLOR = "#8b8d98";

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

/**
 * Rosca com legenda. Tocar numa fatia mostra o valor no centro; com `onSelect`, tocar na
 * linha da legenda abre o detalhe (toque longo so destaca).
 */
export function Donut({ slices, size = 180, centerLabel = "Total", onSelect }: {
  slices: Slice[]; size?: number; centerLabel?: string; onSelect?: (key: string) => void;
}) {
  const s = useStyles();
  const money = useMoney();
  const [selected, setSelected] = useState<string | null>(null);
  const stroke = 24;
  const r = (size - stroke - 8) / 2;
  const circ = 2 * Math.PI * r;
  const total = slices.reduce((sum, x) => sum + x.value, 0);
  if (total <= 0) return null;
  const sel = slices.find((x) => x.key === selected);
  const toggle = (key: string) => setSelected((k) => (k === key ? null : key));
  const centerText = money(sel ? sel.value : total);
  const centerW = size - 2 * (stroke + 14);

  let offset = 0;
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ alignSelf: "center", width: size, height: size }}>
        <Svg width={size} height={size}>
          <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
            {slices.map((x) => {
              const len = (x.value / total) * circ;
              const visible = slices.length > 1 ? Math.max(len - 3, 0.5) : len;
              const el = (
                <Circle
                  key={x.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={x.color}
                  strokeWidth={sel?.key === x.key ? stroke + 8 : stroke}
                  strokeOpacity={sel && sel.key !== x.key ? 0.3 : 1}
                  strokeDasharray={`${visible} ${circ - visible}`}
                  strokeDashoffset={-offset}
                  onPress={() => toggle(x.key)}
                />
              );
              offset += len;
              return el;
            })}
          </G>
        </Svg>
        <View style={s.donutCenter} pointerEvents="none">
          <Text style={s.donutLabel} numberOfLines={1}>{sel ? sel.label : centerLabel}</Text>
          <Text style={[s.donutValue, { fontSize: fitFont(centerText, centerW, 18), lineHeight: 24 }]} numberOfLines={1}>
            {centerText}
          </Text>
          {sel ? <Text style={s.donutLabel}>{percent(sel.value / total)}</Text> : null}
        </View>
      </View>
      <View style={{ gap: 10 }}>
        {slices.map((x) => (
          <Pressable
            key={x.key}
            onPress={() => (onSelect && x.key !== "__outras" ? onSelect(x.key) : toggle(x.key))}
            onLongPress={() => toggle(x.key)}
            style={[s.donutRow, sel && sel.key !== x.key && { opacity: 0.45 }]}
            hitSlop={4}
          >
            <View style={[s.swatch, { backgroundColor: x.color, width: 12, height: 12 }]} />
            <Text style={s.donutRowLabel} numberOfLines={1}>{x.label}</Text>
            <Text style={s.donutPct}>{percent(x.value / total)}</Text>
            <Text style={s.donutRowValue}>{money(x.value)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Barras verticais de uma serie (historico de uma categoria). Tocar mostra o valor. */
export function SimpleBars({ data, color, height = 140 }: { data: { label: string; value: number }[]; color: string; height?: number }) {
  const c = useColors();
  const s = useStyles();
  const money = useMoney();
  const { width, onLayout } = useWidth();
  const [sel, setSel] = useState(data.length - 1);
  const top = 6;
  const bottom = 20;
  const plotH = height - top - bottom;
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const groupW = width / Math.max(data.length, 1);
  const barW = Math.min(28, groupW - 10);
  return (
    <View>
      <View style={s.tooltipRow}>
        <Text style={s.tooltipTitle}>{data[sel]?.label}</Text>
        <Text style={s.tooltipValue}>{money(data[sel]?.value ?? 0)}</Text>
      </View>
      <View onLayout={onLayout}>
        <Svg width={width} height={height}>
          <Line x1={0} x2={width} y1={top + plotH} y2={top + plotH} stroke={c.gridLine} strokeWidth={1} />
          {data.map((d, i) => {
            const h = (d.value / max) * plotH;
            const cx = i * groupW + groupW / 2;
            return (
              <G key={d.label + i} onPress={() => setSel(i)}>
                <Rect x={i * groupW} y={0} width={groupW} height={height} fill="transparent" />
                <Path d={barPath(cx - barW / 2, top + plotH - h, barW, h)} fill={color} opacity={i === sel ? 1 : 0.45} />
                <SvgText x={cx} y={height - 5} fontSize={11} fill={i === sel ? c.text : c.textSubtle} textAnchor="middle">{d.label}</SvgText>
              </G>
            );
          })}
        </Svg>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  legend: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginTop: spacing.sm },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendText: { fontSize: 12, color: c.textMuted },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  tooltipRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.sm, minHeight: 20, gap: spacing.sm },
  tooltipTitle: { fontSize: 13, fontWeight: "800", color: c.text },
  tooltipValue: { fontSize: 13, fontWeight: "700", color: c.text },
  donutCenter: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  donutLabel: { fontSize: 12, color: c.textMuted, fontWeight: "700" },
  donutValue: { color: c.text, fontWeight: "800" },
  donutRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  donutRowLabel: { flex: 1, fontSize: 14, color: c.text },
  donutPct: { width: 40, textAlign: "right", fontSize: 13, color: c.textMuted },
  donutRowValue: { minWidth: 96, textAlign: "right", fontSize: 14, fontWeight: "700", color: c.text },
}));
