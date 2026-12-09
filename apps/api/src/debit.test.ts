import { describe, expect, it } from "vitest";
import { isDebitCardPurchase } from "@meus-gastos/shared";

describe("isDebitCardPurchase", () => {
  it("reconhece compras no cartao de debito", () => {
    for (const d of [
      "DEBITO VISA ELECTRON BRASIL PADARIA X",
      "COMPRA CARTAO DEB MC 08/12 MERCADO",
      "Compra no débito - Loja Y",
      "VISA ELECTRON SUPERMERCADO",
      "Compra Cartão Débito Farmacia",
    ]) expect(isDebitCardPurchase(d), d).toBe(true);
  });
  it("ignora o que nao e cartao", () => {
    for (const d of [
      "PIX ENVIADO FULANO",
      "DEBITO AUTOMATICO LUZ",
      "TARIFA BANCARIA",
      "PAGAMENTO FATURA CARTAO",
      "ESTORNO DEBITO VISA ELECTRON",
      "Transferências",
    ]) expect(isDebitCardPurchase(d), d).toBe(false);
  });
});
