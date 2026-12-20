import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowDown, ArrowUp, ChevronRight } from "lucide-react";
import { BarraDivisao } from "@/components/app/BarraDivisao";
import { variacao, type Rendimento } from "@/lib/rendimento";
import { brl, dataBR, mesAno } from "@/lib/format";
import { plural } from "@/lib/texto";
import { cn } from "@/lib/utils";

const nomeDoMes = (mes: string) => (mesAno(mes).split(" ")[0] ?? "").toLowerCase();

/**
 * Cartão abaixo do calendário (visão Mês): quanto o mês rende somando concluídos e agendados,
 * a divisão Ana/dona do mês inteiro (agendados estimados pelo % gravado), a comparação com o mês
 * anterior, o lucro previsto da Ana (parte dela menos as despesas do mês) e um aviso dos agendados
 * de dias que já passaram sem concluir.
 */
export function ResumoDoMes({
  mes, rendimento: r, anterior, despesas, esquecidos, dona, onAbrirDia,
}: {
  mes: string;
  rendimento: Rendimento;
  /** Total do mês anterior pela mesma regra (null enquanto carrega). */
  anterior: { mes: string; total: number } | null;
  /** Soma das despesas lançadas no mês. */
  despesas: number;
  esquecidos: { quantos: number; primeiroDia: string | null };
  dona: string;
  onAbrirDia: (dia: string) => void;
}) {
  const nome = nomeDoMes(mes);
  const vazio = r.concluido.atendimentos === 0 && r.agendado.atendimentos === 0 && r.retidos.atendimentos === 0;
  const pct = anterior ? variacao(r.total, anterior.total) : null;
  const lucro = Math.round((r.ana - despesas) * 100) / 100;

  if (vazio && despesas === 0) {
    return (
      <p className="mt-3 rounded-2xl border border-dashed bg-card/60 px-4 py-3 text-sm text-muted-foreground">
        Nenhum atendimento em {nome}.
      </p>
    );
  }

  return (
    <section aria-labelledby="rendimento-mes-titulo" className="mt-3 space-y-4 rounded-2xl border bg-card p-4">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="rendimento-mes-titulo" className="text-sm font-medium text-muted-foreground">
            Rendimento de {nome}
          </h3>
          {pct !== null && anterior && (
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold tabular-nums",
                pct > 0 ? "text-emerald-700" : "text-muted-foreground",
              )}
            >
              {pct > 0 ? <ArrowUp className="size-3.5" aria-hidden /> : pct < 0 ? <ArrowDown className="size-3.5" aria-hidden /> : null}
              {pct === 0 ? `igual a ${nomeDoMes(anterior.mes)}` : `${Math.abs(pct)}% ${pct > 0 ? "a mais" : "a menos"} que ${nomeDoMes(anterior.mes)}`}
              <span className="sr-only"> ({nomeDoMes(anterior.mes)}: {brl(anterior.total)})</span>
            </span>
          )}
        </div>
        <p className="font-display text-3xl tabular-nums">{brl(r.total)}</p>
        <p className="text-xs text-muted-foreground">
          Concluídos e agendados{r.retidos.atendimentos > 0 ? ", mais sinais retidos" : ""}
          {r.agendado.atendimentos > 0 ? "; a parte agendada é previsão" : ""}.
          {r.taxas > 0 && <span className="tabular-nums"> Taxas já descontadas: {brl(r.taxas)}.</span>}
        </p>
      </div>

      <BarraDivisao ana={r.ana} dona={r.dona} nomeDona={dona} />

      <dl className="divide-y rounded-xl bg-muted/60 px-3 text-sm">
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt>
            <span className="font-medium">Concluído</span>
            <span className="text-muted-foreground"> · {plural(r.concluido.atendimentos, "atendimento", "atendimentos")}</span>
          </dt>
          <dd className="font-semibold tabular-nums">{brl(r.concluido.valor)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt>
            <span className="font-medium">Agendado</span>
            <span className="text-muted-foreground"> · {plural(r.agendado.atendimentos, "atendimento", "atendimentos")}</span>
            {r.agendado.sinais > 0 && (
              <span className="block text-xs text-muted-foreground tabular-nums">{brl(r.agendado.sinais)} já recebidos de sinal</span>
            )}
          </dt>
          <dd className="font-semibold tabular-nums">{brl(r.agendado.valor)}</dd>
        </div>
        {r.retidos.atendimentos > 0 && (
          <div className="flex items-center justify-between gap-3 py-2.5">
            <dt>
              <span className="font-medium">Sinais retidos</span>
              <span className="text-muted-foreground"> · {plural(r.retidos.atendimentos, "atendimento", "atendimentos")}</span>
            </dt>
            <dd className="font-semibold tabular-nums">{brl(r.retidos.valor)}</dd>
          </div>
        )}
      </dl>

      <div className="space-y-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-semibold">Lucro previsto da Ana</p>
          <p className={cn("font-display text-xl tabular-nums", lucro < 0 && "text-destructive")}>{brl(lucro)}</p>
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          Parte da Ana {brl(r.ana)} − despesas do mês {brl(despesas)}
        </p>
        <Link
          to="/despesas"
          search={{ mes }}
          className="-mx-1 flex min-h-11 items-center justify-between rounded-xl px-1 text-sm font-medium text-primary active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Ver despesas <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>

      {esquecidos.quantos > 0 && esquecidos.primeiroDia && (
        <button
          type="button"
          onClick={() => onAbrirDia(esquecidos.primeiroDia!)}
          className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-left text-sm text-amber-900 ring-1 ring-amber-300 transition-transform duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <b>{plural(esquecidos.quantos, "agendamento", "agendamentos")}</b> de dias que já passaram ainda sem concluir.
            <span className="block text-xs">Toque para abrir o primeiro ({dataBR(esquecidos.primeiroDia).slice(0, 5)}).</span>
          </span>
          <ChevronRight className="size-4 shrink-0" aria-hidden />
        </button>
      )}
    </section>
  );
}
