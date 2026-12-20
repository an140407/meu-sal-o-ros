import { brl, dataBR, diaSemana, horaHM, parseValor, type Forma } from "./format";
import { primeiroNome } from "./links";
import type { Recebedor } from "./pagamentos";

/** Colunas do sinal no atendimento (tudo nulo = sem sinal). */
export type CamposSinal = {
  sinal_valor?: number | string | null;
  sinal_forma?: string | null;
  sinal_recebedor?: string | null;
  sinal_em?: string | null;
  sinal_devolvido_em?: string | null;
};

/** O banco já tem as colunas do sinal (SQL 0011 aplicado)? Antes disso, os botões do sinal não aparecem. */
export const temSinalNoBanco = (linha: object | null | undefined) => !!linha && ("sinal_valor" in linha || "sinal_padrao" in linha);

/** O dinheiro que a cliente mandou antes para segurar o horário. */
export type Sinal = { valor: number; forma: Forma; recebedor: Recebedor; em: string | null };

/** O sinal que a cliente mandou e que ainda vale (não foi devolvido), ou null. */
export function sinalAtivo(a: CamposSinal): Sinal | null {
  const valor = Number(a.sinal_valor);
  if (a.sinal_valor == null || !(valor > 0) || a.sinal_devolvido_em) return null;
  return {
    valor,
    forma: (a.sinal_forma ?? "pix") as Forma,
    recebedor: a.sinal_recebedor === "simone" ? "simone" : "ana",
    em: a.sinal_em ?? null,
  };
}

/**
 * Falta ou cancelamento com sinal que ficou com a Ana: o sinal vira o rendimento daquele horário
 * (entra no dia, no acerto com a dona e no mês). Devolvido não conta.
 */
export const sinalRetido = (a: CamposSinal & { status: string }): Sinal | null =>
  a.status === "faltou" || a.status === "cancelado" ? sinalAtivo(a) : null;

/** Sinal que foi devolvido à cliente (só para a nota no histórico), ou null. */
export function sinalDevolvido(a: CamposSinal): { valor: number; em: string } | null {
  const valor = Number(a.sinal_valor);
  return a.sinal_valor != null && valor > 0 && a.sinal_devolvido_em ? { valor, em: a.sinal_devolvido_em } : null;
}

/** Confere o valor digitado: maior que zero e, quando o atendimento tem total, até o total. */
export function validarSinal(texto: string, total: number): { valor: number } | { erro: string } {
  const v = parseValor(texto);
  if (!Number.isFinite(v) || v <= 0) return { erro: "Informe o valor do sinal." };
  if (total > 0 && Math.round(v * 100) > Math.round(total * 100)) {
    return { erro: `O sinal não pode passar do total do atendimento (${brl(total)}).` };
  }
  return { valor: Math.round(v * 100) / 100 };
}

/** Colunas para gravar o sinal (ou para tirar, com null). */
export function colunasDoSinal(s: Sinal | null, hoje: string) {
  return s
    ? { sinal_valor: s.valor, sinal_forma: s.forma, sinal_recebedor: s.recebedor, sinal_em: s.em ?? hoje, sinal_devolvido_em: null }
    : { sinal_valor: null, sinal_forma: null, sinal_recebedor: null, sinal_em: null, sinal_devolvido_em: null };
}

/**
 * Mensagem para cobrar o sinal pelo WhatsApp: "Oi, Bia! Para garantir seu horário de sábado,
 * 20/12, às 14:00, preciso de um sinal de R$ 30,00 no Pix. Chave: ...". Sem valor ou sem chave,
 * a frase fica sem essa parte.
 */
export function mensagemCobrarSinal(p: { cliente: string; data: string; hora: string | null; valor: number | null; chavePix: string | null }) {
  const quando = `${diaSemana(p.data).toLowerCase()}, ${dataBR(p.data).slice(0, 5)}${p.hora ? `, às ${horaHM(p.hora)}` : ""}`;
  const valor = p.valor && p.valor > 0 ? ` de ${brl(p.valor)}` : "";
  const chave = p.chavePix?.trim() ? ` Chave: ${p.chavePix.trim()}` : "";
  return `Oi, ${primeiroNome(p.cliente)}! Para garantir seu horário de ${quando}, preciso de um sinal${valor} no Pix.${chave} Quando mandar, me envia o comprovante, por favor.`;
}
