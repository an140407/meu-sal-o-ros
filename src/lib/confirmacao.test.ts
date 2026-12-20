import { describe, expect, it } from "vitest";
import { estadoConfirmacao, temConfirmacaoNoBanco } from "./confirmacao";
import { diaHoraDoInstante } from "./format";
import { mensagemConfirmacao } from "./links";

describe("estadoConfirmacao", () => {
  it("nada, enviado e confirmado (só em agendado)", () => {
    expect(estadoConfirmacao({ status: "agendado" })).toBeNull();
    expect(estadoConfirmacao({ status: "agendado", lembrete_enviado_em: "2026-12-20T15:50:00Z" })).toBe("enviado");
    expect(estadoConfirmacao({ status: "agendado", lembrete_enviado_em: "2026-12-20T15:50:00Z", confirmado_em: "2026-12-20T16:05:00Z" })).toBe("confirmado");
    expect(estadoConfirmacao({ status: "agendado", confirmado_em: "2026-12-20T16:05:00Z" })).toBe("confirmado");
    expect(estadoConfirmacao({ status: "realizado", confirmado_em: "2026-12-20T16:05:00Z" })).toBeNull();
    expect(estadoConfirmacao({ status: "cancelado", lembrete_enviado_em: "2026-12-20T15:50:00Z" })).toBeNull();
  });
  it("sem as colunas no banco (antes do SQL), não há confirmação", () => {
    expect(temConfirmacaoNoBanco({ id: "x", status: "agendado" })).toBe(false);
    expect(temConfirmacaoNoBanco({ id: "x", confirmado_em: null })).toBe(true);
  });
  it("mostra o instante no fuso do salão", () => {
    expect(diaHoraDoInstante("2026-12-20T15:50:00Z")).toBe("20/12 às 12:50");
    expect(diaHoraDoInstante("2026-12-21T02:30:00Z")).toBe("20/12 às 23:30");
    expect(diaHoraDoInstante(null)).toBe("");
  });
});

describe("mensagemConfirmacao (modelo da Ana)", () => {
  const base = { cliente: "Claudia Ramos", servicos: ["MF- GERAL"], data: "2026-12-07", hora: "08:30:00", hoje: "2026-12-06" };

  it("igual ao print: amanhã, serviço, pergunta em negrito", () => {
    expect(mensagemConfirmacao(base)).toBe(
      "Olá Claudia, tudo bem? 🤎\n" +
        "Este é um lembrete para o seu atendimento, dia (Amanhã) 7 de Dezembro às 08:30.\n" +
        "Serviço: MF- GERAL\n" +
        "*Posso confirmar?*\n" +
        "Obrigada 🫶",
    );
  });
  it("hoje, dia da semana e vários serviços", () => {
    expect(mensagemConfirmacao({ ...base, hoje: "2026-12-07" }).split("\n")[1]).toBe(
      "Este é um lembrete para o seu atendimento, dia (Hoje) 7 de Dezembro às 08:30.",
    );
    const m = mensagemConfirmacao({ ...base, data: "2026-12-21", hoje: "2026-12-19", servicos: ["Pé gel", " Blindagem "] }).split("\n");
    expect(m[1]).toBe("Este é um lembrete para o seu atendimento, dia (Segunda) 21 de Dezembro às 08:30.");
    expect(m[2]).toBe("Serviços: Pé gel + Blindagem");
  });
  it("sem hora e sem serviço, a mensagem continua certa", () => {
    expect(mensagemConfirmacao({ ...base, hora: null, servicos: [] }).split("\n")).toEqual([
      "Olá Claudia, tudo bem? 🤎",
      "Este é um lembrete para o seu atendimento, dia (Amanhã) 7 de Dezembro.",
      "*Posso confirmar?*",
      "Obrigada 🫶",
    ]);
  });
  it("virada de mês e de ano no Amanhã", () => {
    expect(mensagemConfirmacao({ ...base, data: "2027-01-01", hoje: "2026-12-31" }).split("\n")[1]).toBe(
      "Este é um lembrete para o seu atendimento, dia (Amanhã) 1 de Janeiro às 08:30.",
    );
  });
});
