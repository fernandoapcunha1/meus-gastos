/** Cores e espacamentos do app. Mude aqui para ajustar o visual inteiro. */
export const colors = {
  background: "#f4f5f2",
  surface: "#ffffff",
  surfaceMuted: "#eef0ec",
  border: "#e2e5df",
  text: "#18231d",
  textMuted: "#5f6b63",
  textSubtle: "#8a948d",
  primary: "#2f6f55",
  primarySoft: "#dcebe3",
  expense: "#c2412d",
  income: "#2f7d4f",
  pending: "#b7791f",
  // Cor de cada instituicao/beneficio nos cards e na lista.
  bradesco: "#cc092f",
  nubank: "#820ad1",
  refeicao: "#e67e22",
  alimentacao: "#2b8a3e",
};

export const radius = { sm: 8, md: 14, lg: 20 };
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

export const font = {
  title: { fontSize: 26, fontWeight: "700" as const, color: colors.text },
  section: { fontSize: 17, fontWeight: "700" as const, color: colors.text },
  body: { fontSize: 15, color: colors.text },
  caption: { fontSize: 13, color: colors.textMuted },
};
