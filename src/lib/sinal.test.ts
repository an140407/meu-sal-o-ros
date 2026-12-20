import { describe, expect, it } from "vitest";
import { colunasDoSinal, mensagemCobrarSinal, sinalAtivo, sinalDevolvido, sinalRetido, validarSinal } from "./sinal";

/** Intl usa espaço não separável entre "R$" e o número. */
const sp = (s: string) => s.replace(/\u00a0/g, " ");
const comSinal = { sinal_valor: "30.00", sinal_forma: "pix", sinal_recebedor: "simone", sinal_em: "2026-12-18", sinal_devolvido_em: null };

describe("estado do sinal", () => {
  it("ativo: valor vindo do banco como texto vira número, com forma e quem recebeu", () => {
    expect(sinalAtivo(comSinal)).toEqual({ valor: 30, forma: "pix", recebedor: "simone", em: "2026-12-18" });
    expect(sinalAtivo({})).toBeNull();
    expect(sinalAtivo({ ...comSinal, sinal_devolvido_em: "2026-12-19" })).toBeNull();
  });

  it("retido só em falta ou cancelamento, e só se não foi devolvido", () => {
    expect(sinalRetido({ ...comSinal, status: "faltou" })?.valor).toBe(30);
    expect(sinalRetido({ ...comSinal, status: "cancelado" })?.valor).toBe(30);
    expect(sinalRetido({ ...comSinal, status: "agendado" })).toBeNull();
    expect(sinalRetido({ ...comSinal, status: "realizado" })).toBeNull();
    expect(sinalRetido({ ...comSinal, status: "cancelado", sinal_devolvido_em: "2026-12-19" })).toBeNull();
  });

  it("devolvido fica só como nota", () => {
    expect(sinalDevolvido({ ...comSinal, sinal_devolvido_em: "2026-12-19" })).toEqual({ valor: 30, em: "2026-12-19" });
    expect(sinalDevolvido(comSinal)).toBeNull();
  });
});

describe("validarSinal", () => {
  it("aceita vírgula e arredonda centavos", () => {
    expect(validarSinal("30", 150)).toEqual({ valor: 30 });
    expect(validarSinal("30,5", 150)).toEqual({ valor: 30.5 });
    expect(validarSinal("150,00", 150)).toEqual({ valor: 150 });
  });
  it("recusa vazio, zero e mais que o total", () => {
    expect(validarSinal("", 150)).toEqual({ erro: "Informe o valor do sinal." });
    expect(validarSinal("0", 150)).toEqual({ erro: "Informe o valor do sinal." });
    const r = validarSinal("150,01", 150);
    expect("erro" in r && sp(r.erro)).toBe("O sinal não pode passar do total do atendimento (R$ 150,00).");
  });
  it("sem total (agendamento sem serviço), qualquer valor positivo passa", () => {
    expect(validarSinal("40", 0)).toEqual({ valor: 40 });
  });
});

describe("colunasDoSinal", () => {
  it("grava com a data de hoje quando não tem data, e limpa tudo com null", () => {
    expect(colunasDoSinal({ valor: 30, forma: "dinheiro", recebedor: "ana", em: null }, "2026-12-19")).toEqual({
      sinal_valor: 30, sinal_forma: "dinheiro", sinal_recebedor: "ana", sinal_em: "2026-12-19", sinal_devolvido_em: null,
    });
    expect(Object.values(colunasDoSinal(null, "2026-12-19")).every((v) => v === null)).toBe(true);
  });
});

describe("mensagemCobrarSinal", () => {
  it("dia, hora, valor e chave Pix", () => {
    expect(sp(mensagemCobrarSinal({ cliente: "Bia Souza", data: "2026-12-20", hora: "14:00:00", valor: 30, chavePix: " ana@pix.com " }))).toBe(
      "Oi, Bia! Para garantir seu horário de domingo, 20/12, às 14:00, preciso de um sinal de R$ 30,00 no Pix. Chave: ana@pix.com Quando mandar, me envia o comprovante, por favor.",
    );
  });
  it("sem valor e sem chave, a frase continua certa", () => {
    expect(mensagemCobrarSinal({ cliente: "Bia", data: "2026-12-21", hora: null, valor: null, chavePix: "" })).toBe(
      "Oi, Bia! Para garantir seu horário de segunda, 21/12, preciso de um sinal no Pix. Quando mandar, me envia o comprovante, por favor.",
    );
  });
});
