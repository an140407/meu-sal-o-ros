import { agregarPorServico, type ItemServico } from "./itens";
import { sinalRetido, type CamposSinal } from "./sinal";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Os `n` meses que terminam em `mesAtual` ("YYYY-MM"), do mais antigo ao mais recente. */
export function mesesPeriodo(mesAtual: string, n: number): string[] {
  const [y, m] = mesAtual.split("-").map(Number) as [number, number];
  return Array.from({ length: n }, (_, i) => {
    const t = y * 12 + (m - 1) - (n - 1 - i);
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
  });
}

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "2026-10" → "out/26" */
export const mesCurto = (mes: string) => `${MESES_CURTOS[Number(mes.slice(5, 7)) - 1]}/${mes.slice(2, 4)}`;

/**
 * Tira os meses vazios do começo (antes do primeiro atendimento realizado), para o gráfico
 * não abrir com barras zeradas. Sem nenhum mês com dados, devolve a lista inteira.
 */
export function aPartirDoPrimeiroMes<T extends { qtd: number }>(porMes: T[]): T[] {
  const i = porMes.findIndex((m) => m.qtd > 0);
  return i <= 0 ? porMes : porMes.slice(i);
}

export type AtendimentoEstat = CamposSinal & {
  data: string;
  status: string;
  valor_bruto: number | string;
  valor_liquido: number | string;
  percentual_ana: number | string;
  cliente_id: string;
  clientes: { nome: string } | null;
  /** Serviços do atendimento (ver itensDoAtendimento). */
  itens: ItemServico[];
};

export type Ranking = { id: string; nome: string; qtd: number; valor: number };

const top5 = (m: Map<string, Ranking>) =>
  [...m.values()]
    .map((r) => ({ ...r, valor: r2(r.valor) }))
    .sort((a, b) => b.qtd - a.qtd || b.valor - a.valor || a.nome.localeCompare(b.nome))
    .slice(0, 5);

/**
 * Estatísticas dos `meses` informados. Dinheiro, contagens e rankings usam só 'realizado';
 * faturamento e parte da Ana vêm dos totais dos atendimentos; "serviços mais feitos" conta
 * por item (qtd = itens daquele serviço, valor = soma dos valores desses itens);
 * a taxa de faltas/cancelamentos é (faltou + cancelado) ÷ registros do período com data até
 * `hoje` (agendamentos futuros ainda não tiveram chance de faltar).
 */
export function estatisticas(atendimentos: AtendimentoEstat[], meses: string[], hoje: string) {
  const noPeriodo = atendimentos.filter((a) => meses.includes(a.data.slice(0, 7)));
  const realizados = noPeriodo.filter((a) => a.status === "realizado");
  // Sinal que ficou numa falta ou cancelamento também é faturamento (e entra na parte da Ana).
  const retidos = noPeriodo.flatMap((a) => {
    const s = sinalRetido(a);
    return s ? [{ data: a.data, valor: s.valor, ana: (s.valor * Number(a.percentual_ana)) / 100 }] : [];
  });

  const porMes = meses.map((mes) => {
    const doMes = realizados.filter((a) => a.data.startsWith(mes));
    const sinais = retidos.filter((r) => r.data.startsWith(mes));
    return {
      mes,
      bruto: r2(doMes.reduce((s, a) => s + Number(a.valor_bruto), 0) + sinais.reduce((s, r) => s + r.valor, 0)),
      ana: r2(
        doMes.reduce((s, a) => s + (Number(a.valor_liquido) * Number(a.percentual_ana)) / 100, 0) +
          sinais.reduce((s, r) => s + r.ana, 0),
      ),
      qtd: doMes.length,
    };
  });

  const clientes = new Map<string, Ranking>();
  for (const a of realizados) {
    const v = Number(a.valor_bruto);
    const c = clientes.get(a.cliente_id) ?? { id: a.cliente_id, nome: a.clientes?.nome ?? "—", qtd: 0, valor: 0 };
    clientes.set(a.cliente_id, { ...c, qtd: c.qtd + 1, valor: c.valor + v });
  }

  const bruto = r2(porMes.reduce((s, m) => s + m.bruto, 0));
  const ateHoje = noPeriodo.filter((a) => a.data <= hoje);
  const faltas = ateHoje.filter((a) => a.status === "faltou").length;
  const cancelados = ateHoje.filter((a) => a.status === "cancelado").length;

  return {
    porMes,
    realizados: realizados.length,
    bruto,
    ana: r2(porMes.reduce((s, m) => s + m.ana, 0)),
    ticketMedio: realizados.length ? r2(realizados.reduce((s, a) => s + Number(a.valor_bruto), 0) / realizados.length) : 0,
    topServicos: agregarPorServico(realizados.flatMap((a) => a.itens)),
    topClientes: top5(clientes),
    faltas,
    cancelados,
    totalAgendamentos: ateHoje.length,
    taxaFaltasCancelamentos: ateHoje.length ? (faltas + cancelados) / ateHoje.length : 0,
  };
}
