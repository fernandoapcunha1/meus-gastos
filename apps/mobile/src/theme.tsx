/**
 * Tema claro e escuro. As telas pegam as cores com useColors() e criam estilos com makeStyles(),
 * que recria o StyleSheet so quando o tema muda. Mude aqui para ajustar o visual inteiro.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { StyleSheet, useColorScheme, type TextStyle } from "react-native";
import { useData } from "./data/store";

/**
 * Cores que nao mudam com o tema: marcas dos bancos, vales e contas manuais.
 * Aparecem como fundo de cartao com texto branco; como icone, o IconBubble clareia
 * no tema escuro as que ficariam apagadas (ver `readableOn`).
 */
export const palette = {
  brand: "#2a8199",
  // Cor de cada instituicao (nome como em detectInstitution) nos cards e na lista.
  // Cores da marca, escurecidas quando claras demais (amarelo, laranja, azul-claro) para
  // ler texto branco por cima e icone sobre o fundo claro (contraste >= 3:1).
  institutions: {
    Bradesco: "#cc092f",
    Nubank: "#820ad1",
    Santander: "#ec0000",
    "99Pay": "#9e7600",
    "Itaú": "#e35f00",
    Caixa: "#005ca9",
    "Banco do Brasil": "#3a4fd9",
    Inter: "#e06400",
    "C6 Bank": "#242424",
    PicPay: "#0e8f45",
    "Mercado Pago": "#007fc2",
    PagBank: "#0f8a5f",
    "BTG Pactual": "#0b2a5b",
    XP: "#1f1f1f",
    Sicredi: "#3a8a12",
    Sicoob: "#00513f",
    Original: "#00894a",
    Neon: "#0088a8",
    Banrisul: "#00468c",
    BV: "#1d3fbf",
  } as Record<string, string>,
  refeicao: "#e67e22",
  alimentacao: "#2b8a3e",
  // Contas manuais criadas pelo usuario (uma cor por conta).
  manual: ["#2a8199", "#7a5c99", "#b5651d", "#3d7a5a", "#a14d6b", "#4a6fa5"],
};

export type Colors = {
  scheme: "light" | "dark";
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  /** Fundo preenchido com texto branco (botoes, cartao de destaque): no escuro, o primary e claro demais. */
  primarySolid: string;
  /** Destaque: aba ativa, links e barras. */
  accent: string;
  income: string;
  expense: string;
  pending: string;
  gridLine: string;
  /** Series dos graficos (azul/laranja: validadas para daltonismo; verde/vermelho nao passam). */
  chartIncome: string;
  chartExpense: string;
};

const light: Colors = {
  scheme: "light",
  background: "#f3f6f8",
  surface: "#ffffff",
  surfaceMuted: "#eaf0f2",
  border: "#dde5e9",
  text: "#13232a",
  textMuted: "#55666d",
  textSubtle: "#8a989d",
  primary: "#2a8199",
  primaryDark: "#1b5d70",
  primarySoft: "#dcf0f5",
  primarySolid: "#2a8199",
  accent: "#3a95ad",
  income: "#1f9d63",
  expense: "#e0484d",
  pending: "#d98e04",
  gridLine: "#e7edf0",
  chartIncome: "#257de0",
  chartExpense: "#f47230",
};

const dark: Colors = {
  scheme: "dark",
  background: "#0d1417",
  surface: "#162125",
  surfaceMuted: "#1e2b30",
  border: "#26363c",
  text: "#ecf3f5",
  textMuted: "#a2b3b9",
  textSubtle: "#6f8288",
  primary: "#45b2cc",
  primaryDark: "#1d6c80",
  primarySoft: "#173a44",
  primarySolid: "#1d6c80",
  accent: "#5cc0d8",
  income: "#3dd68c",
  expense: "#ff6b70",
  pending: "#ffb224",
  gridLine: "#22313a",
  chartIncome: "#338ced",
  chartExpense: "#e76624",
};

export type Font = {
  title: TextStyle;
  section: TextStyle;
  body: TextStyle;
  caption: TextStyle;
};

function makeFont(c: Colors): Font {
  return {
    title: { fontSize: 26, fontWeight: "700", color: c.text },
    section: { fontSize: 17, fontWeight: "700", color: c.text },
    body: { fontSize: 15, color: c.text },
    caption: { fontSize: 13, color: c.textMuted },
  };
}
const fonts = new Map<Colors, Font>([[light, makeFont(light)], [dark, makeFont(dark)]]);

export type ThemePref = "system" | "light" | "dark";
const THEME_KEY = "theme";

type ThemeState = { colors: Colors; pref: ThemePref; setPref: (p: ThemePref) => void };

const ThemeContext = createContext<ThemeState>({ colors: light, pref: "system", setPref: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { svc } = useData();
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>(
    () => (svc.repo.getSetting(THEME_KEY) as ThemePref | undefined) ?? "system",
  );
  const setPref = useCallback(
    (p: ThemePref) => {
      svc.repo.setSetting(THEME_KEY, p);
      setPrefState(p);
    },
    [svc],
  );
  const scheme = pref === "system" ? (system === "dark" ? "dark" : "light") : pref;
  const value = useMemo(() => ({ colors: scheme === "dark" ? dark : light, pref, setPref }), [scheme, pref, setPref]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
export const useColors = () => useContext(ThemeContext).colors;
export const useFont = () => fonts.get(useColors())!;

/** O que o StyleSheet.create aceita (o tipo interno do RN muda de nome entre versoes). */
type StyleInput = Parameters<typeof StyleSheet.create>[0];

/** Estilos que dependem do tema: `const useStyles = makeStyles((colors, font) => ({ ... }))`. */
export function makeStyles<S extends StyleInput>(fn: (c: Colors, font: Font) => S & StyleInput): () => Readonly<S> {
  const cache = new Map<Colors, Readonly<S>>();
  return function useStyles() {
    const c = useColors();
    let s = cache.get(c);
    if (!s) {
      s = StyleSheet.create(fn(c, fonts.get(c)!)) as Readonly<S>;
      cache.set(c, s);
    }
    return s;
  };
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function mixWithWhite(hex: string, t: number): string {
  const ch = (i: number) => {
    const v = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(v + (255 - v) * t).toString(16).padStart(2, "0");
  };
  return `#${ch(1)}${ch(3)}${ch(5)}`;
}

/**
 * A mesma cor, clareada ate ter contraste >= 3:1 sobre `bg` (so no tema escuro: marcas
 * escuras como C6 ou BTG sumiriam no fundo). Cores fora do formato #rrggbb voltam iguais.
 */
export function readableOn(color: string, c: Colors): string {
  if (c.scheme !== "dark" || !/^#[0-9a-f]{6}$/i.test(color)) return color;
  for (let t = 0; t <= 0.8; t += 0.1) {
    const candidate = t === 0 ? color : mixWithWhite(color, t);
    if (contrast(candidate, c.surface) >= 3) return candidate;
  }
  return mixWithWhite(color, 0.8);
}

export const radius = { sm: 8, md: 14, lg: 20 };
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
