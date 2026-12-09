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

export const radius = { sm: 8, md: 14, lg: 20 };
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

export const font = {
  title: { fontSize: 26, fontWeight: "700" as const, color: colors.text },
  section: { fontSize: 17, fontWeight: "700" as const, color: colors.text },
  body: { fontSize: 15, color: colors.text },
  caption: { fontSize: 13, color: colors.textMuted },
};
