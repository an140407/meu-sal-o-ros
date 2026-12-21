import { describe, expect, it } from "vitest";
import { duracaoCurta, emColunas, faixaDaGrade, horaDoToque, parteDaAna, porHoraCurto, resumoDoDia, vaosDesde, vaosLivres, valorPorHora } from "./grade";

const h = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const f = (a: string, b: string) => ({ inicio: h(a), fim: h(b) });
const txt = (v: { inicio: number; fim: number }) =>
  `${String(Math.floor(v.inicio / 60)).padStart(2, "0")}:${String(v.inicio % 60).padStart(2, "0")}-${String(Math.floor(v.fim / 60)).padStart(2, "0")}:${String(v.fim % 60).padStart(2, "0")}`;
const expediente = f("08:00", "19:00");

describe("faixaDaGrade", () => {
  it("é o expediente quando tudo cabe nele", () => {
    expect(faixaDaGrade(expediente, [f("09:00", "10:00")])).toEqual(expediente);
  });
  it("estica para quem está fora do expediente, em meias horas cheias", () => {
    expect(txt(faixaDaGrade(expediente, [f("07:40", "08:30"), f("18:30", "19:10")]))).toBe("07:30-19:30");
  });
});

describe("emColunas", () => {
  it("sem sobreposição, uma coluna para cada um", () => {
    const r = emColunas([{ id: "a", ...f("09:00", "10:00") }, { id: "b", ...f("10:00", "11:00") }]);
    expect(r.map((x) => [x.id, x.coluna, x.colunas])).toEqual([["a", 0, 1], ["b", 0, 1]]);
  });
  it("encaixe divide a largura só no grupo que se sobrepõe", () => {
    const r = emColunas([
      { id: "a", ...f("09:00", "10:30") },
      { id: "b", ...f("09:30", "10:00") },
      { id: "c", ...f("10:00", "11:00") },
      { id: "d", ...f("14:00", "15:00") },
    ]);
    expect(r.map((x) => [x.id, x.coluna, x.colunas])).toEqual([["a", 0, 2], ["b", 1, 2], ["c", 1, 2], ["d", 0, 1]]);
  });
  it("sobreposição curta (cliente que chega 10 min antes) não divide a largura", () => {
    const r = emColunas([{ id: "raquiele", ...f("11:00", "14:10") }, { id: "priscila", ...f("14:00", "15:00") }]);
    expect(r.map((x) => [x.id, x.coluna, x.colunas])).toEqual([["raquiele", 0, 1], ["priscila", 0, 1]]);
  });
});

describe("vaosLivres", () => {
  const ocupados = [f("08:30", "10:40"), f("11:00", "14:00"), f("14:00", "15:00"), f("16:30", "17:40"), f("17:40", "18:40")];

  it("acha os horários livres do expediente (como na agenda da Ana do print)", () => {
    expect(vaosLivres(expediente, ocupados, 0).map(txt)).toEqual(["08:00-08:30", "10:40-11:00", "15:00-16:30", "18:40-19:00"]);
  });
  it("hoje: só a partir de agora; bloqueio também ocupa", () => {
    expect(vaosLivres(expediente, [...ocupados, f("12:00", "13:00")], h("15:20")).map(txt)).toEqual(["15:20-16:30", "18:40-19:00"]);
  });
  it("vão pequeno não conta e dia todo ocupado não tem vão", () => {
    expect(vaosLivres(expediente, [f("08:00", "12:50"), f("13:00", "19:00")], 0)).toEqual([]);
    expect(vaosLivres(expediente, [f("08:00", "19:00")], 0)).toEqual([]);
  });
  it("dia vazio é um vão só, do expediente inteiro", () => {
    expect(vaosLivres(expediente, [], 0).map(txt)).toEqual(["08:00-19:00"]);
  });
  it("atendimento fora do expediente não cria vão fora dele", () => {
    expect(vaosLivres(expediente, [f("07:00", "08:30"), f("18:30", "20:00")], 0).map(txt)).toEqual(["08:30-18:30"]);
  });
});

describe("toque e textos", () => {
  it("toque vai para a meia hora cheia, sem sair do vão", () => {
    const vao = f("13:00", "16:30");
    expect(horaDoToque(vao, h("14:12"))).toBe(h("14:00"));
    expect(horaDoToque(f("10:40", "11:00"), h("10:45"))).toBe(h("10:40"));
    expect(horaDoToque(vao, h("13:05"))).toBe(h("13:00"));
  });
  it("duração curta", () => {
    expect([20, 60, 80, 130, 660].map(duracaoCurta)).toEqual(["20 min", "1h", "1h20", "2h10", "11h"]);
  });
  it("vãos: futuro desde o começo, hoje desde agora, passado nenhum", () => {
    expect(vaosDesde("2026-12-21", "2026-12-19", h("10:07"))).toBe(0);
    expect(vaosDesde("2026-12-19", "2026-12-19", h("10:07"))).toBe(h("10:10"));
    expect(vaosDesde("2026-12-18", "2026-12-19", h("10:07"))).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("valor por hora e resumo do dia", () => {
  it("Raquel: R$ 150 em 130 min = R$ 69/h; parte da Ana (70%) = R$ 48/h", () => {
    expect(porHoraCurto(valorPorHora(150, 130))).toBe("R$ 69/h");
    const ana = parteDaAna({ status: "agendado", valor_bruto: 150, valor_liquido: 150, percentual_ana: 70 });
    expect(ana).toBe(105);
    expect(porHoraCurto(valorPorHora(ana, 130))).toBe("R$ 48/h");
    expect(valorPorHora(100, 0)).toBe(0);
  });
  it("concluído usa o líquido; agendado, o valor", () => {
    expect(parteDaAna({ status: "realizado", valor_bruto: 100, valor_liquido: "95.00", percentual_ana: "70" })).toBeCloseTo(66.5);
  });
  it("resumo: encaixe sobreposto conta uma vez no tempo, mas os dois valores somam", () => {
    const r = resumoDoDia([
      { ...f("08:30", "10:40"), valor: 150, ana: 105 },
      { ...f("10:40", "10:55"), valor: 15, ana: 10.5 },
      { ...f("11:00", "14:10"), valor: 200, ana: 140 },
      { ...f("14:00", "15:00"), valor: 70, ana: 49 },
    ]);
    expect(r.minutos).toBe(130 + 15 + 190 + 50);
    expect(duracaoCurta(r.minutos)).toBe("6h25");
    expect(r.valor).toBe(435);
    expect(porHoraCurto(r.porHora)).toBe("R$ 68/h");
    expect(porHoraCurto(r.anaPorHora)).toBe("R$ 47/h");
    expect(resumoDoDia([]).minutos).toBe(0);
  });
});
