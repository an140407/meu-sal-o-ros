import { divisao, type AtendimentoDivisao } from "./acerto";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Só concluídos e agendados contam; faltas e cancelamentos ficam fora. */
const CONTA = ["realizado", "agendado"];

export type Rendimento = {
  /** Total que as clientes pagam no mês: concluído + agendado. */
  total: number;
  concluido: { atendimentos: number; valor: number };
  agendado: { atendimentos: number; valor: number };
  /** Parte da Ana: concluído pelo líquido real × % + agendado estimado pelo valor × % gravado. */
  ana: number;
  /** Parte da dona do salão (o resto). */
  dona: number;
  /** Taxas de cartão já descontadas nos concluídos. */
  taxas: number;
};

/**
 * Rendimento do mês `mes` ("2026-12"): concluído + agendado. Nos concluídos a divisão é a real
 * (a mesma do Acerto); nos agendados ainda não houve pagamento, então a divisão é estimada pelo
 * valor e pelo % da Ana gravado em cada atendimento.
 */
export function rendimentoDoMes(atendimentos: AtendimentoDivisao[], mes: string): Rendimento {
  const doMes = atendimentos.filter((a) => a.data.startsWith(mes));
  const feito = divisao(doMes);
  const agendados = doMes.filter((a) => a.status === "agendado");
  let valorAgendado = 0;
  let anaAgendado = 0;
  for (const a of agendados) {
    const v = Number(a.valor_bruto) || 0;
    valorAgendado += v;
    anaAgendado += (v * (Number(a.percentual_ana) || 0)) / 100;
  }
  const ana = r2(feito.ana + anaAgendado);
  return {
    total: r2(feito.bruto + valorAgendado),
    concluido: { atendimentos: feito.atendimentos, valor: feito.bruto },
    agendado: { atendimentos: agendados.length, valor: r2(valorAgendado) },
    ana,
    dona: r2(feito.liquido + valorAgendado - ana),
    taxas: feito.taxas,
  };
}

/** Total de cada dia (concluído + agendado), para o calendário do mês. */
export function totaisPorDia(atendimentos: Pick<AtendimentoDivisao, "data" | "status" | "valor_bruto">[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const a of atendimentos) {
    if (!CONTA.includes(a.status)) continue;
    out.set(a.data, r2((out.get(a.data) ?? 0) + (Number(a.valor_bruto) || 0)));
  }
  return out;
}

/** Soma do mês pela mesma regra (para comparar com o mês anterior). */
export const totalDoMes = (atendimentos: Pick<AtendimentoDivisao, "data" | "status" | "valor_bruto">[], mes: string) =>
  r2([...totaisPorDia(atendimentos.filter((a) => a.data.startsWith(mes))).values()].reduce((s, v) => s + v, 0));

const umaCasa = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

/** Valor curto para a célula do dia: 480, 1,2 mil, 12 mil (vazio quando é zero). */
export function valorCurto(v: number): string {
  if (!(v > 0)) return "";
  if (v < 1000) return String(Math.round(v));
  if (v < 10000) return `${umaCasa.format(Math.round(v / 100) / 10)} mil`;
  return `${Math.round(v / 1000)} mil`;
}

/**
 * Variação do mês sobre o anterior, em % inteiro (positivo = subiu). Sem valor no mês anterior
 * não há como comparar: null.
 */
export function variacao(atual: number, anterior: number): number | null {
  if (!(anterior > 0)) return null;
  return Math.round(((atual - anterior) / anterior) * 100);
}

/**
 * Agendados de dias que já passaram (antes de hoje) no mês: provavelmente feitos e não concluídos,
 * ou faltas não marcadas. Devolve quantos são e o dia mais antigo, para abrir direto nele.
 */
export function agendadosEsquecidos(atendimentos: Pick<AtendimentoDivisao, "data" | "status">[], mes: string, hoje: string) {
  const dias = atendimentos
    .filter((a) => a.status === "agendado" && a.data.startsWith(mes) && a.data < hoje)
    .map((a) => a.data)
    .sort();
  return { quantos: dias.length, primeiroDia: dias[0] ?? null };
}
