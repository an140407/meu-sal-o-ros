import { describe, expect, it } from "vitest";
import { agendadosEsquecidos, rendimentoDoMes, totalDoMes, totaisPorDia, valorCurto, variacao } from "./rendimento";
import type { AtendimentoDivisao } from "./acerto";

const at = (data: string, status: string, valor: number, o: Partial<AtendimentoDivisao> = {}): AtendimentoDivisao => ({
  data, status, valor_bruto: valor, valor_liquido: valor, percentual_ana: 70,
  pagamentos: status === "realizado" ? [{ valor, recebedor: "ana", taxa_percentual: 0 }] : [],
  ...o,
});

describe("rendimentoDoMes", () => {
  const lista = [
    at("2026-12-01", "realizado", 100),
    at("2026-12-02", "realizado", 50),
    at("2026-12-10", "agendado", 200),
    at("2026-12-20", "agendado", 80),
    at("2026-12-05", "cancelado", 300),
    at("2026-12-06", "faltou", 120),
    at("2026-11-30", "realizado", 999), // outro mês (aparece na grade, não conta)
    at("2027-01-02", "agendado", 999),
  ];

  it("soma concluído + agendado do mês; faltas, cancelados e outros meses ficam fora", () => {
    const r = rendimentoDoMes(lista, "2026-12");
    expect(r.total).toBe(430);
    expect(r.concluido).toEqual({ atendimentos: 2, valor: 150 });
    expect(r.agendado).toEqual({ atendimentos: 2, valor: 280, sinais: 0 });
    expect(r.retidos).toEqual({ atendimentos: 0, valor: 0 });
  });

  it("divide o mês inteiro: concluído pela divisão real, agendado pelo % gravado", () => {
    const r = rendimentoDoMes([...lista, at("2026-12-11", "agendado", 100, { percentual_ana: 50 })], "2026-12");
    // concluído 150 × 70% = 105; agendado 280 × 70% + 100 × 50% = 246
    expect(r.ana).toBe(351);
    expect(r.dona).toBe(179);
    expect(r.ana + r.dona).toBe(r.total);
  });

  it("taxa de cartão nos concluídos: a divisão é sobre o líquido e a taxa aparece à parte", () => {
    const r = rendimentoDoMes([at("2026-12-01", "realizado", 100, { valor_liquido: 95 }), at("2026-12-02", "agendado", 100)], "2026-12");
    expect(r).toMatchObject({ total: 200, taxas: 5, ana: 136.5, dona: 58.5 });
  });

  it("mês sem nada", () => {
    expect(rendimentoDoMes([], "2026-12")).toEqual({
      total: 0, concluido: { atendimentos: 0, valor: 0 }, agendado: { atendimentos: 0, valor: 0, sinais: 0 },
      retidos: { atendimentos: 0, valor: 0 }, ana: 0, dona: 0, taxas: 0,
    });
  });

  describe("com sinal", () => {
    const sinal = (valor: number, o: Partial<AtendimentoDivisao> = {}): Partial<AtendimentoDivisao> =>
      ({ sinal_valor: valor, sinal_forma: "pix", sinal_recebedor: "ana", sinal_em: "2026-12-01", ...o });

    it("agendado com sinal: o valor do mês é o mesmo, e mostra quanto já veio de sinal", () => {
      const r = rendimentoDoMes([at("2026-12-10", "agendado", 150, sinal(30)), at("2026-12-11", "agendado", 80)], "2026-12");
      expect(r.total).toBe(230);
      expect(r.agendado).toEqual({ atendimentos: 2, valor: 230, sinais: 30 });
    });

    it("falta ou cancelamento com sinal retido entra no total e na divisão; devolvido não", () => {
      const r = rendimentoDoMes(
        [
          at("2026-12-01", "realizado", 100),
          at("2026-12-02", "faltou", 150, sinal(30)),
          at("2026-12-03", "cancelado", 150, sinal(20)),
          at("2026-12-04", "cancelado", 150, sinal(40, { sinal_devolvido_em: "2026-12-03" })),
        ],
        "2026-12",
      );
      expect(r.concluido).toEqual({ atendimentos: 1, valor: 100 });
      expect(r.retidos).toEqual({ atendimentos: 2, valor: 50 });
      expect(r.total).toBe(150);
      expect(r.ana).toBe(105); // (100 + 50) × 70%
      expect(r.dona).toBe(45);
    });

    it("sinal retido aparece no valor do dia e no total do mês (para comparar com o anterior)", () => {
      const lista = [at("2026-11-03", "faltou", 150, sinal(30)), at("2026-11-03", "agendado", 60), at("2026-11-04", "cancelado", 99)];
      expect([...totaisPorDia(lista).entries()]).toEqual([["2026-11-03", 90]]);
      expect(totalDoMes(lista, "2026-11")).toBe(90);
    });
  });
});

describe("totais por dia e do mês", () => {
  it("cada dia soma concluído + agendado", () => {
    const m = totaisPorDia([at("d1", "realizado", 100), at("d1", "agendado", 50.5), at("d1", "faltou", 70), at("d2", "cancelado", 10)]);
    expect([...m.entries()]).toEqual([["d1", 150.5]]);
  });
  it("total do mês pela mesma regra", () => {
    expect(totalDoMes([at("2026-11-03", "realizado", 100), at("2026-11-29", "agendado", 60), at("2026-12-01", "realizado", 500)], "2026-11")).toBe(160);
  });
});

describe("valorCurto", () => {
  it("cabe na célula do dia", () => {
    expect(valorCurto(0)).toBe("");
    expect(valorCurto(480)).toBe("480");
    expect(valorCurto(480.6)).toBe("481");
    expect(valorCurto(999.4)).toBe("999");
    expect(valorCurto(1000)).toBe("1 mil");
    expect(valorCurto(1240)).toBe("1,2 mil");
    expect(valorCurto(9960)).toBe("10 mil");
    expect(valorCurto(12400)).toBe("12 mil");
  });
});

describe("variacao", () => {
  it("% sobre o mês anterior", () => {
    expect(variacao(7450, 6650)).toBe(12);
    expect(variacao(90, 100)).toBe(-10);
    expect(variacao(100.2, 100)).toBe(0);
    expect(variacao(500, 0)).toBeNull();
  });
});

describe("agendadosEsquecidos", () => {
  it("só agendados do mês antes de hoje, com o dia mais antigo", () => {
    const r = agendadosEsquecidos(
      [at("2026-12-09", "agendado", 1), at("2026-12-03", "agendado", 1), at("2026-12-10", "agendado", 1), at("2026-12-02", "realizado", 1), at("2026-11-28", "agendado", 1)],
      "2026-12",
      "2026-12-10",
    );
    expect(r).toEqual({ quantos: 2, primeiroDia: "2026-12-03" });
    expect(agendadosEsquecidos([], "2026-12", "2026-12-10")).toEqual({ quantos: 0, primeiroDia: null });
  });
});
