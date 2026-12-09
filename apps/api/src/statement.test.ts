import { describe, expect, it } from "vitest";
import {
  decodeStatement, MeusGastos, parseAmount, parseDate, parseStatement, Repository, StatementError,
} from "@meus-gastos/core";
import { openDatabase } from "./db/database.js";

const OFX = `OFXHEADER:100
DATA:OFXSGML
VERSION:102
CHARSET:1252

<OFX>
<BANKMSGSRSV1><STMTTRNRS><STMTRS>
<BANKTRANLIST>
<DTSTART>20261201
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261203100000[-3:BRT]
<TRNAMT>-45.90
<FITID>abc-1
<MEMO>Compra no débito - PADARIA BOM PAO
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261205
<TRNAMT>3500,00
<FITID>abc-2
<NAME>SALARIO
<MEMO>Transferência recebida
</STMTTRN>
</BANKTRANLIST>
</STMTRS></STMTTRNRS></BANKMSGSRSV1>
</OFX>`;

function latin1(text: string): Uint8Array {
  return Uint8Array.from([...text].map((c) => c.charCodeAt(0)));
}

describe("leitura de valores e datas", () => {
  it("valores em varios formatos", () => {
    expect(parseAmount("R$ 1.234,56")).toBe(1234.56);
    expect(parseAmount("-1234.56")).toBe(-1234.56);
    expect(parseAmount("1,234.56")).toBe(1234.56);
    expect(parseAmount("(12,00)")).toBe(-12);
    expect(parseAmount("12,00-")).toBe(-12);
    expect(parseAmount("12,00 D")).toBe(-12);
    expect(parseAmount("12.50")).toBe(12.5);
    expect(parseAmount("1.234.567")).toBe(1234567);
    expect(parseAmount("abc")).toBeNaN();
  });

  it("datas em varios formatos", () => {
    expect(parseDate("25/12/2026")).toBe("2026-12-25");
    expect(parseDate("25/12/26")).toBe("2026-12-25");
    expect(parseDate("2026-12-25T10:00:00")).toBe("2026-12-25");
    expect(parseDate("31/02/2026")).toBeUndefined();
  });
});

describe("OFX", () => {
  it("le lancamentos, com acento em Windows-1252", () => {
    const p = parseStatement(decodeStatement(latin1(OFX)));
    expect(p.format).toBe("ofx");
    expect(p.lines).toEqual([
      { date: "2026-12-03", amount: -45.9, description: "Compra no débito - PADARIA BOM PAO", fitId: "abc-1" },
      { date: "2026-12-05", amount: 3500, description: "SALARIO - Transferência recebida", fitId: "abc-2" },
    ]);
  });

  it("le UTF-8 com BOM", () => {
    const bytes = new TextEncoder().encode("﻿" + OFX);
    expect(parseStatement(decodeStatement(bytes)).lines[0].description).toBe("Compra no débito - PADARIA BOM PAO");
  });
});

describe("CSV", () => {
  it("extrato de conta com virgula e data dd/mm/aaaa", () => {
    const csv = `Data,Valor,Identificador,Descrição
03/12/2026,-45.90,id1,Compra no débito - Padaria
05/12/2026,3500.00,id2,"Transferência recebida, salário"`;
    const p = parseStatement(csv);
    expect(p.suggestInvert).toBe(false);
    expect(p.lines).toEqual([
      { date: "2026-12-03", amount: -45.9, description: "Compra no débito - Padaria" },
      { date: "2026-12-05", amount: 3500, description: "Transferência recebida, salário" },
    ]);
  });

  it("fatura de cartao (date,title,amount) sugere inverter o sinal", () => {
    const p = parseStatement(`date,title,amount\n2026-12-03,Ifood,52.30\n2026-12-04,Estorno,-10.00`);
    expect(p.suggestInvert).toBe(true);
    expect(p.lines.map((l) => l.amount)).toEqual([52.3, -10]);
  });

  it("ponto e virgula, linhas antes do cabecalho e valor 1.234,56", () => {
    const csv = `Extrato da conta;;\nAgencia 0001;;\n\ndata;lançamento;valor\n01/12/2026;ALUGUEL;-1.234,56\n02/12/2026;SALDO DO DIA;0,00`;
    expect(parseStatement(csv).lines).toEqual([{ date: "2026-12-01", amount: -1234.56, description: "ALUGUEL" }]);
  });

  it("colunas separadas de entrada e saida", () => {
    const csv = `Data;Histórico;Crédito;Débito\n01/12/2026;PIX RECEBIDO;150,00;\n02/12/2026;UBER;;23,40`;
    expect(parseStatement(csv).lines.map((l) => l.amount)).toEqual([150, -23.4]);
  });

  it("arquivo sem colunas reconheciveis da erro claro", () => {
    expect(() => parseStatement("a,b,c\n1,2,3")).toThrow(StatementError);
  });
});

describe("importar numa conta manual", () => {
  function setup() {
    const repo = new Repository(openDatabase(":memory:"));
    let n = 0;
    const svc = new MeusGastos({ repo, newId: () => `id${++n}` });
    const acc = svc.createAccount({ name: "Conta Inter" });
    return { svc, acc };
  }

  it("grava, classifica e nao duplica ao importar de novo", () => {
    const { svc, acc } = setup();
    const { lines } = parseStatement(decodeStatement(latin1(OFX)));
    expect(svc.importStatement(acc.id, lines)).toEqual({ imported: 2, duplicates: 0 });
    expect(svc.importStatement(acc.id, lines)).toEqual({ imported: 0, duplicates: 2 });
    const txs = svc.transactions({ accountId: acc.id, from: "2026-12-01", to: "2026-12-31" });
    expect(txs.map((t) => [t.description, t.amount, t.group])).toEqual([
      ["SALARIO - Transferência recebida", 3500, "renda"],
      ["Compra no débito - PADARIA BOM PAO", -45.9, "alimentacao"],
    ]);
    expect(svc.accounts().find((a) => a.id === acc.id)?.balance).toBe(3454.1);
  });

  it("dois lancamentos iguais no mesmo dia viram dois (CSV sem id)", () => {
    const { svc, acc } = setup();
    const { lines } = parseStatement(`Data;Descricao;Valor\n01/12/2026;Cafe;-5,00\n01/12/2026;Cafe;-5,00`);
    expect(svc.importStatement(acc.id, lines).imported).toBe(2);
    expect(svc.importStatement(acc.id, lines).imported).toBe(0);
  });

  it("inverte o sinal quando pedido e recusa conta que nao e manual", () => {
    const { svc, acc } = setup();
    const { lines } = parseStatement(`date,title,amount\n2026-12-03,Ifood,52.30`);
    svc.importStatement(acc.id, lines, { invert: true });
    expect(svc.transactions({ accountId: acc.id, from: "2026-12-01" })[0].amount).toBe(-52.3);
    expect(() => svc.importStatement("nao-existe", lines)).toThrow();
  });
});
