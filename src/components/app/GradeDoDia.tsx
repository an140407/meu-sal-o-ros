import { useEffect, useState } from "react";
import { CheckCheck, Lock, Plus, Timer, UserX } from "lucide-react";
import type { Atendimento } from "@/lib/data";
import { diaInteiro, horarioDoBloqueio, tituloBloqueio, type Bloqueio } from "@/lib/bloqueios";
import { brl, formaLabel, horaAgora, horaDeMinutos, horaHM, minutos } from "@/lib/format";
import {
  PX_POR_MIN, duracaoCurta, emColunas, faixaDaGrade, horaDoToque, parteDaAna, porHoraCurto, resumoDoDia, vaosDesde, vaosLivres, valorPorHora,
  type Faixa,
} from "@/lib/grade";
import { nomesItens } from "@/lib/itens";
import { sinalAtivo, sinalRetido } from "@/lib/sinal";
import { estadoConfirmacao } from "@/lib/confirmacao";
import { cn } from "@/lib/utils";

const COR: Record<string, string> = {
  agendado: "border-l-sky-400 bg-sky-50 text-sky-950",
  realizado: "border-l-emerald-500 bg-emerald-50 text-emerald-950",
  // Fundo sólido (sem transparência): num encaixe a falta fica por cima sem misturar as cores.
  faltou: "border-l-amber-400 bg-amber-50 text-amber-950/70",
};
/** "R$ 69 por hora" para o leitor de tela (o "/h" ele lê mal). */
const porHoraFalado = (v: number) => `${Math.round(v)} reais por hora`;
const HACHURA = { backgroundImage: "repeating-linear-gradient(135deg, oklch(0.86 0.012 20 / 0.55) 0 5px, transparent 5px 11px)" };
const MIN_ITEM = 15;

/** Hora atual, atualizada a cada minuto (para a linha do "agora"). */
function useAgora() {
  const [agora, setAgora] = useState(horaAgora);
  useEffect(() => {
    const t = setInterval(() => setAgora(horaAgora()), 60_000);
    return () => clearInterval(t);
  }, []);
  return agora;
}

/**
 * O dia numa linha do tempo, de meia em meia hora: atendimentos (agendados, concluídos e faltas,
 * estas apagadas) no horário, com duração e quanto rende a hora; bloqueios hachurados; vãos livres
 * do expediente escritos ("Livre · 1h20"). Tocar num vão agenda naquele horário (na meia hora
 * onde tocou). No topo, o resumo do dia: tempo atendendo e média por hora.
 */
export function GradeDoDia({
  dia, hoje, expediente, atendimentos, bloqueios, onAbrir, onBloqueio, onAgendar,
}: {
  dia: string;
  hoje: string;
  /** "08:00" e "19:00" dos Ajustes. */
  expediente: { inicio: string; fim: string };
  /** Os que aparecem na grade (agendados, concluídos e faltas, com hora). Cancelados ficam de fora. */
  atendimentos: Atendimento[];
  bloqueios: Bloqueio[];
  onAbrir: (a: Atendimento) => void;
  onBloqueio: (b: Bloqueio) => void;
  onAgendar: (hora: string) => void;
}) {
  const agora = minutos(useAgora());
  const exp: Faixa = { inicio: minutos(expediente.inicio), fim: minutos(expediente.fim) };
  const itens = emColunas(
    atendimentos
      .filter((a) => a.hora)
      .map((a) => ({ a, inicio: minutos(a.hora!), fim: minutos(a.hora!) + Math.max(a.duracao_min, MIN_ITEM) })),
  );
  const blocos = bloqueios.map((b) =>
    diaInteiro(b) ? { b, inicio: exp.inicio, fim: exp.fim, todo: true } : { b, inicio: minutos(b.hora_inicio!), fim: minutos(b.hora_fim!), todo: false },
  );
  const faixa = faixaDaGrade(exp, [...itens, ...blocos]);
  const vaos = vaosLivres(exp, [...itens, ...blocos], vaosDesde(dia, hoje, agora));
  const y = (m: number) => (m - faixa.inicio) * PX_POR_MIN;
  const alto = (ini: number, fim: number) => (fim - ini) * PX_POR_MIN;
  const marcas: number[] = [];
  for (let m = faixa.inicio; m <= faixa.fim; m += 30) marcas.push(m);
  const mostraAgora = dia === hoje && agora > faixa.inicio && agora < faixa.fim;
  // Resumo: só o que rende (falta não conta), com a duração real de cada um.
  const resumo = resumoDoDia(
    itens
      .filter((it) => it.a.status !== "faltou")
      .map((it) => ({
        inicio: it.inicio,
        fim: it.inicio + it.a.duracao_min,
        valor: Number(it.a.valor_bruto) || 0,
        ana: parteDaAna(it.a),
      })),
  );

  // Em ordem de horário, para o leitor de tela ler o dia na sequência.
  const elementos = [
    ...vaos.map((v) => ({ inicio: v.inicio, ordem: 0, el: <Vao key={`v${v.inicio}`} v={v} top={y(v.inicio)} onAgendar={onAgendar} /> })),
    ...blocos.map((x) => ({
      inicio: x.inicio,
      ordem: 1,
      el: (
        <button
          key={x.b.id}
          type="button"
          onClick={() => onBloqueio(x.b)}
          aria-label={`${x.todo ? "Dia bloqueado" : `Bloqueado ${horarioDoBloqueio(x.b)}`}: ${tituloBloqueio(x.b)}`}
          className="absolute inset-x-1 flex items-start gap-1.5 overflow-hidden rounded-xl border border-zinc-300 px-2 py-1 text-left text-xs font-semibold text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ ...HACHURA, top: x.todo ? 0 : y(x.inicio) + 1.5, height: x.todo ? alto(faixa.inicio, faixa.fim) : alto(x.inicio, x.fim) - 3 }}
        >
          <Lock className="mt-0.5 size-3 shrink-0" aria-hidden />
          <span className="truncate">{x.todo ? "Dia bloqueado" : horarioDoBloqueio(x.b)} · {tituloBloqueio(x.b)}</span>
        </button>
      ),
    })),
    ...itens.map((it) => ({ inicio: it.inicio, ordem: 2, el: <Bloco key={it.a.id} it={it} top={y(it.inicio)} onAbrir={onAbrir} /> })),
  ].sort((a, b) => a.inicio - b.inicio || a.ordem - b.ordem);

  return (
    <section aria-label="Agenda do dia em grade" className="rounded-2xl border bg-card py-4 pr-2">
      {resumo.minutos > 0 && (
        <div className="mb-4 ml-3 mr-1 flex items-center gap-2.5 rounded-xl bg-muted/70 px-3 py-2">
          <Timer className="size-5 shrink-0 text-primary" aria-hidden />
          <p className="min-w-0 text-sm leading-tight">
            <span className="font-semibold">{duracaoCurta(resumo.minutos)} atendendo</span>
            <span className="tabular-nums text-muted-foreground"> · {brl(resumo.valor)}</span>
            <span className="block text-xs tabular-nums text-muted-foreground">
              Média {porHoraCurto(resumo.porHora)} · <span className="font-semibold text-foreground">Ana {porHoraCurto(resumo.anaPorHora)}</span>
            </span>
          </p>
        </div>
      )}
      <div className="relative" style={{ height: alto(faixa.inicio, faixa.fim) }}>
        {marcas.map((m) => (
          <div key={m} aria-hidden className="absolute inset-x-0" style={{ top: y(m) }}>
            <span
              className={cn(
                "absolute left-0 w-12 -translate-y-1/2 pr-2 text-right text-[11px] tabular-nums",
                m % 60 === 0 ? "font-semibold text-foreground/70" : "text-muted-foreground",
              )}
            >
              {horaDeMinutos(m)}
            </span>
            <div className={cn("ml-12 border-t", m % 60 === 0 ? "border-border" : "border-dashed border-border/70")} />
          </div>
        ))}
        <div className="absolute inset-y-0 left-12 right-0">
          {/* Fora do expediente (só aparece se alguém foi marcado fora dele). */}
          {faixa.inicio < exp.inicio && <div aria-hidden className="absolute inset-x-0 top-0" style={{ ...HACHURA, height: alto(faixa.inicio, exp.inicio) }} />}
          {faixa.fim > exp.fim && <div aria-hidden className="absolute inset-x-0" style={{ ...HACHURA, top: y(exp.fim), height: alto(exp.fim, faixa.fim) }} />}
          {elementos.map((e) => e.el)}
          {mostraAgora && (
            <div aria-hidden className="pointer-events-none absolute inset-x-0 z-20 flex items-center" style={{ top: y(agora) - 1 }}>
              <span className="-ml-1 size-2.5 rounded-full bg-rose-500 ring-2 ring-card" />
              <span className="h-0.5 flex-1 bg-rose-500" />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** Vão livre: toque agenda na meia hora onde tocou (pelo teclado, no começo do vão). */
function Vao({ v, top, onAgendar }: { v: Faixa; top: number; onAgendar: (hora: string) => void }) {
  const dur = v.fim - v.inicio;
  const altura = dur * PX_POR_MIN - 4;
  return (
    <button
      type="button"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const tocado = e.detail === 0 ? v.inicio : v.inicio + (e.clientY - r.top) / PX_POR_MIN;
        onAgendar(horaDeMinutos(horaDoToque(v, tocado)));
      }}
      aria-label={`Livre das ${horaDeMinutos(v.inicio)} às ${horaDeMinutos(v.fim)}, ${duracaoCurta(dur)}. Agendar`}
      className="absolute inset-x-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-primary/35 text-primary transition-colors duration-150 active:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      style={{ top: top + 2, height: altura }}
    >
      {/* Fundo no texto para a linha da hora não cortar o "Livre". */}
      <span className="flex flex-col items-center rounded-lg bg-card px-2">
        <span className="flex items-center gap-1 text-xs font-semibold">
          <Plus className="size-3.5" aria-hidden /> Livre · {duracaoCurta(dur)}
        </span>
        {altura >= 56 && (
          <span className="text-[11px] tabular-nums text-primary/70">
            {horaDeMinutos(v.inicio)}–{horaDeMinutos(v.fim)}
          </span>
        )}
      </span>
    </button>
  );
}

/** Atendimento na grade: quanto mais longo, mais linhas cabem (duração e valor por hora incluídos). */
function Bloco({
  it, top, onAbrir,
}: {
  it: Faixa & { a: Atendimento; coluna: number; colunas: number };
  top: number;
  onAbrir: (a: Atendimento) => void;
}) {
  const { a } = it;
  const dur = it.fim - it.inicio;
  const minutosReais = a.duracao_min;
  const nome = a.clientes?.nome ?? "—";
  const intervalo = `${horaHM(a.hora)}–${horaDeMinutos(minutos(a.hora!) + a.duracao_min)}`;
  const servicos = nomesItens(a.itens);
  const faltou = a.status === "faltou";
  const retido = faltou ? sinalRetido(a) : null;
  const sinal = a.status === "agendado" ? sinalAtivo(a) : null;
  const confirmado = estadoConfirmacao(a) === "confirmado";
  const valor = Number(a.valor_bruto) || 0;
  const porHora = valorPorHora(valor, minutosReais);
  const anaPorHora = valorPorHora(parteDaAna(a), minutosReais);
  const textoHora = `${porHoraCurto(porHora)} · Ana ${porHoraCurto(anaPorHora)}`;
  const iconeConfirmado = confirmado ? <CheckCheck className="mr-0.5 inline size-3.5 -translate-y-px text-violet-700" aria-hidden /> : null;
  const estado = faltou ? "faltou" : a.status === "realizado" ? "realizado" : confirmado ? "confirmado" : "agendado";
  const rotulo = [
    intervalo,
    `${minutosReais} minutos`,
    nome,
    servicos,
    estado,
    !faltou ? `${porHoraFalado(porHora)}, Ana ${porHoraFalado(anaPorHora)}` : null,
    sinal ? `sinal pago ${brl(sinal.valor)}` : null,
    retido ? `sinal retido ${brl(retido.valor)}` : null,
  ].filter(Boolean).join(", ");
  const riscado = faltou ? "line-through decoration-1" : "";
  return (
    <button
      type="button"
      onClick={() => onAbrir(a)}
      aria-label={rotulo}
      className={cn(
        "absolute z-10 overflow-hidden rounded-xl border border-l-4 px-2 text-left shadow-sm transition-transform duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        COR[a.status] ?? COR["agendado"],
        // Botão centraliza o conteúdo por padrão: aqui o texto começa no topo.
        dur < 30 ? "flex items-center py-0" : "flex flex-col justify-start py-1",
      )}
      style={{
        top: top + 1.5,
        height: dur * PX_POR_MIN - 3,
        left: `calc(${(it.coluna / it.colunas) * 100}% + 4px)`,
        width: `calc(${100 / it.colunas}% - 8px)`,
      }}
    >
      {dur < 30 ? (
        <span className="block min-w-0 truncate text-xs">
          {iconeConfirmado}
          {faltou && <span className="font-semibold text-amber-800">Faltou · </span>}
          <span className="font-semibold tabular-nums">{horaHM(a.hora)}</span>
          <span className="tabular-nums opacity-75"> · {minutosReais} min</span> · <span className={cn("font-semibold", riscado)}>{nome}</span> · {servicos}
        </span>
      ) : dur < 50 ? (
        <>
          <span className="block truncate text-xs">
            {iconeConfirmado}
            <span className="tabular-nums opacity-75">{intervalo} · {minutosReais} min</span> · <span className={cn("font-semibold", riscado)}>{nome}</span>
          </span>
          <span className="block truncate text-xs">
            {faltou ? (
              <span className="font-semibold text-amber-800">Faltou{retido ? ` · sinal retido ${brl(retido.valor)}` : ""}</span>
            ) : (
              <span className="font-semibold tabular-nums">{textoHora}</span>
            )}
            <span className="opacity-75"> · {servicos}</span>
          </span>
        </>
      ) : (
        <>
          <span className="flex items-center justify-between gap-1 text-[11px]">
            <span className="truncate tabular-nums opacity-75">{intervalo} · {minutosReais} min</span>
            {confirmado && (
              <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-violet-700">
                <CheckCheck className="size-3.5" aria-hidden /> Confirmado
              </span>
            )}
            {faltou && (
              <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-amber-800">
                <UserX className="size-3.5" aria-hidden /> Faltou
              </span>
            )}
          </span>
          <span className={cn("block truncate text-sm font-semibold", riscado)}>{nome}</span>
          <span className="block truncate text-xs opacity-75">{servicos}</span>
          {dur >= 55 && !faltou && (
            <span className="mt-0.5 block truncate text-xs tabular-nums">
              <span className="font-semibold">{brl(valor)}</span> · {textoHora}
            </span>
          )}
          {dur >= 55 && retido && (
            <span className="mt-0.5 block truncate text-xs font-semibold tabular-nums text-amber-800">Sinal retido {brl(retido.valor)}</span>
          )}
          {dur >= 80 && sinal && (
            <span className="block truncate text-xs tabular-nums text-emerald-700">
              Sinal ✓ {brl(sinal.valor)} · {formaLabel(sinal.forma)}
            </span>
          )}
        </>
      )}
    </button>
  );
}
