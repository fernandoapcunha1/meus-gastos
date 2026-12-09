/** Cores e espacamentos do app. Mude aqui para ajustar o visual inteiro. */
export const colors = {
  background: "#f2f6f7",
  surface: "#ffffff",
  surfaceMuted: "#e6eef0",
  border: "#dbe5e8",
  text: "#16262c",
  textMuted: "#56686e",
  textSubtle: "#87969b",
  primary: "#2a8199",
  primarySoft: "#dfeff3",
  // Destaque: aba ativa, links e barras.
  accent: "#3a95ad",
  expense: "#c2412d",
  income: "#2f7d4f",
  pending: "#b7791f",
  // Cor de cada instituicao/beneficio nos cards e na lista.
  bradesco: "#cc092f",
  nubank: "#820ad1",
  refeicao: "#e67e22",
  alimentacao: "#2b8a3e",
  // Contas manuais criadas pelo usuario (uma cor por conta).
  manual: ["#2a8199", "#7a5c99", "#b5651d", "#3d7a5a", "#a14d6b", "#4a6fa5"],
};

export const radius = { sm: 8, md: 14, lg: 20 };
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

export const font = {
  title: { fontSize: 26, fontWeight: "700" as const, color: colors.text },
  section: { fontSize: 17, fontWeight: "700" as const, color: colors.text },
  body: { fontSize: 15, color: colors.text },
  caption: { fontSize: 13, color: colors.textMuted },
};
