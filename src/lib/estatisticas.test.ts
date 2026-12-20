import { describe, expect, it } from "vitest";
import { aPartirDoPrimeiroMes, estatisticas, mesCurto, mesesPeriodo, type AtendimentoEstat } from "./estatisticas";

describe("mesesPeriodo", () => {
  it("lista os últimos n meses, virando o ano", () => {
    expect(mesesPeriodo("2026-10", 3)).toEqual(["2026-08", "2026-09", "2026-10"]);
    expect(mesesPeriodo("2027-02", 6)).toEqual(["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(mesesPeriodo("2026-12", 12)[0]).toBe("2026-01");
    expect(mesesPeriodo("2026-01", 1)).toEqual(["2026-01"]);
  });

  it("mesCurto", () => {
    expect(mesCurto("2026-10")).toBe("out/26");
    expect(mesCurto("2027-01")).toBe("jan/27");
  });
});

const at = (p: Partial<AtendimentoEstat> & { data: string }): AtendimentoEstat => {
  const valor_bruto = p.valor_bruto ?? 100;
  return {
    status: "realizado",
    valor_liquido: 100,
    percentual_ana: 70,
    cliente_id: "c1",
    clientes: { nome: "Ana" },
    itens: [{ servico_id: "s1", nome: "Gel", valor: Number(valor_bruto), duracao_min: 60 }],
    ...p,
    valor_bruto,
  };
};
const item = (servico_id: string | null, nome: string, valor: number) => ({ servico_id, nome, valor, duracao_min: 30 });

describe("estatisticas", () => {
  const meses = ["2026-09", "2026-10"];
  const hoje = "2026-10-31";

  it("soma dinheiro só dos realizados, por mês, e calcula ticket médio", () => {
    const e = estatisticas(
      [
        at({ data: "2026-09-05" }),
        at({ data: "2026-09-20", valor_bruto: 150, valor_liquido: "145.5", percentual_ana: 60 }),
        at({ data: "2026-10-01", valor_bruto: 80, valor_liquido: 80 }),
        at({ data: "2026-10-02", status: "agendado", valor_bruto: 999 }),
        at({ data: "2026-10-03", status: "cancelado", valor_bruto: 999 }),
        at({ data: "2026-08-31", valor_bruto: 999 }), // fora do período
      ],
      meses,
      hoje,
    );
    expect(e.porMes).toEqual([
      { mes: "2026-09", bruto: 250, ana: 157.3, qtd: 2 },
      { mes: "2026-10", bruto: 80, ana: 56, qtd: 1 },
    ]);
    expect(e.realizados).toBe(3);
    expect(e.bruto).toBe(330);
    expect(e.ana).toBe(213.3);
    expect(e.ticketMedio).toBe(110);
  });

  it("ranqueia serviços e clientes por quantidade, depois valor, limitado a 5", () => {
    const lista = [
      ...["s1", "s1", "s2", "s2", "s2", "s3", "s4", "s5", "s6", "s7"].map((s, i) =>
        at({
          data: "2026-10-01",
          valor_bruto: i * 10,
          itens: [item(s, s.toUpperCase(), i * 10)],
          cliente_id: `c${i % 3}`,
          clientes: { nome: `C${i % 3}` },
        }),
      ),
      at({ data: "2026-10-01", itens: [item(null, "Avulso", 100)], status: "faltou" }),
    ];
    const e = estatisticas(lista, meses, hoje);
    expect(e.topServicos.map((s) => [s.nome, s.qtd, s.valor])).toEqual([
      ["S2", 3, 90],
      ["S1", 2, 10],
      ["S7", 1, 90],
      ["S6", 1, 80],
      ["S5", 1, 70],
    ]);
    expect(e.topClientes.map((c) => [c.nome, c.qtd])).toEqual([["C0", 4], ["C2", 3], ["C1", 3]]);
  });

  it("serviços mais feitos contam por item; faturamento pelo total do atendimento", () => {
    const e = estatisticas(
      [
        at({ data: "2026-10-01", valor_bruto: 150, itens: [item("fibra", "Fibra", 100), item("gel", "Gel", 50)] }),
        at({ data: "2026-10-02", valor_bruto: 60, itens: [item("gel", "Gel", 60)] }),
        at({ data: "2026-10-03", status: "agendado", valor_bruto: 999, itens: [item("gel", "Gel", 999)] }),
      ],
      meses,
      hoje,
    );
    expect(e.bruto).toBe(210);
    expect(e.realizados).toBe(2);
    expect(e.ticketMedio).toBe(105);
    expect(e.topServicos.map((s) => [s.nome, s.qtd, s.valor])).toEqual([
      ["Gel", 2, 110],
      ["Fibra", 1, 100],
    ]);
  });

  it("taxa de faltas e cancelamentos só com registros até hoje", () => {
    const e = estatisticas(
      [
        at({ data: "2026-10-01" }),
        at({ data: "2026-10-02", status: "faltou" }),
        at({ data: "2026-10-03", status: "cancelado" }),
        at({ data: "2026-10-04", status: "agendado" }), // hoje: entra
        at({ data: "2026-10-05", status: "agendado" }), // futuro: fora do denominador
        at({ data: "2026-10-20", status: "cancelado" }), // futuro: fora também
        at({ data: "2026-07-01", status: "faltou" }), // fora do período
      ],
      meses,
      "2026-10-04",
    );
    expect([e.faltas, e.cancelados, e.totalAgendamentos, e.taxaFaltasCancelamentos]).toEqual([1, 1, 4, 0.5]);
  });

  it("período só com agendamentos futuros não tem taxa", () => {
    const e = estatisticas([at({ data: "2026-10-10", status: "agendado" })], meses, "2026-10-04");
    expect([e.totalAgendamentos, e.taxaFaltasCancelamentos]).toEqual([0, 0]);
  });

  it("período vazio", () => {
    const e = estatisticas([], meses, hoje);
    expect(e.realizados).toBe(0);
    expect(e.ticketMedio).toBe(0);
    expect(e.taxaFaltasCancelamentos).toBe(0);
    expect(e.porMes.map((m) => m.bruto)).toEqual([0, 0]);
  });
});

describe("estatisticas com sinal retido", () => {
  it("falta com sinal retido entra no faturamento e na parte da Ana, sem mexer no ticket médio", () => {
    const sinal = { sinal_valor: 30, sinal_forma: "pix", sinal_recebedor: "ana", sinal_em: "2026-12-01" };
    const e = estatisticas(
      [
        at({ data: "2026-12-02" }),
        at({ data: "2026-12-03", status: "faltou", valor_bruto: 150, ...sinal }),
        at({ data: "2026-12-04", status: "cancelado", valor_bruto: 150, ...sinal, sinal_devolvido_em: "2026-12-03" }),
      ],
      ["2026-12"],
      "2026-12-31",
    );
    expect(e.porMes[0]).toMatchObject({ bruto: 130, ana: 91, qtd: 1 });
    expect(e.bruto).toBe(130);
    expect(e.ticketMedio).toBe(100);
    expect(e.faltas).toBe(1);
  });
});

describe("aPartirDoPrimeiroMes", () => {
  it("corta só os meses vazios do começo", () => {
    const m = [{ mes: "a", qtd: 0 }, { mes: "b", qtd: 2 }, { mes: "c", qtd: 0 }, { mes: "d", qtd: 1 }];
    expect(aPartirDoPrimeiroMes(m).map((x) => x.mes)).toEqual(["b", "c", "d"]);
  });
  it("sem dados ou já começando com dados, mantém tudo", () => {
    expect(aPartirDoPrimeiroMes([{ qtd: 0 }, { qtd: 0 }])).toHaveLength(2);
    expect(aPartirDoPrimeiroMes([{ qtd: 1 }, { qtd: 0 }])).toHaveLength(2);
  });
});
