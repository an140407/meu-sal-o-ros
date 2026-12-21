import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BadgeCheck, Ban, CalendarClock, CalendarDays, CalendarPlus, Check, CheckCheck, ChevronLeft, ChevronRight, Clock, HandCoins, Lock,
  MessageCircle, Pencil, Plus, Repeat, RotateCcw, Undo2, UserX,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PageHeader, Empty } from "@/components/app/ui-bits";
import { AgendaForm, AvisoSaude } from "@/components/app/AgendaForm";
import { AtendimentoForm } from "@/components/app/AtendimentoForm";
import { ServicosPicker } from "@/components/app/ServicosPicker";
import { PagamentosPicker } from "@/components/app/PagamentosPicker";
import { PainelDoDia } from "@/components/app/PainelDoDia";
import { RecorrenciaPicker } from "@/components/app/RecorrenciaPicker";
import { BloqueioAcoes, CartaoBloqueio, FaixaDiaBloqueado } from "@/components/app/BloqueioAcoes";
import { ResumoDoMes } from "@/components/app/ResumoDoMes";
import { SinalDrawer } from "@/components/app/SinalDrawer";
import { GradeDoDia } from "@/components/app/GradeDoDia";
import {
  STATUS_ATIVOS, criarAgendamentosRecorrentes, proximoMes, salvarAtendimentoComItens, useAgenda, useBloqueios,
  useBloqueiosNasDatas, useClientes, useConfig, useDespesas, useMembrosSeries, useProximosDaCliente, useValoresDoMes,
  type Atendimento, type Status,
} from "@/lib/data";
import { agendadosEsquecidos, rendimentoDoMes, totalDoMes, totaisPorDia, valorCurto } from "@/lib/rendimento";
import { resumoDespesas } from "@/lib/despesas";
import {
  bloqueioQueImpede, datasBloqueadas, diaInteiro, horarioDoBloqueio, pularBloqueios, textoImpedimento, tituloBloqueio,
  type Bloqueio,
} from "@/lib/bloqueios";
import {
  INTERVALO_PADRAO, gerarDatas, intervaloDaSerie, posicaoNaSerie, proximosDaSerie, type Membro,
} from "@/lib/recorrencia";
import { plural } from "@/lib/texto";
import { itensParaForm, limitarDuracao, nomesItens, somaItens, totaisForm, validarItens, type ItemForm } from "@/lib/itens";
import { formaPrincipal, partesIniciais, recebedoresLabel, validarPagamentos, type ParteForm } from "@/lib/pagamentos";
import {
  mensagemCobrarSinal, sinalAtivo, sinalDevolvido, sinalRetido, temSinalNoBanco, type CamposSinal,
} from "@/lib/sinal";
import { mensagemErro } from "@/lib/erros";
import {
  brl, dataBR, diaDoMes, diaHoraDoInstante, diaPorExtenso, diaSemanaCurto, formaLabel, hojeISO, horaAgora, horaDeMinutos, horaHM,
  inicioSemana, mesAno, minutos, somarDias,
} from "@/lib/format";
import { estadoConfirmacao, temConfirmacaoNoBanco } from "@/lib/confirmacao";
import { gradeMes } from "@/lib/agenda";
import { linkGoogleAgenda, linkWhatsapp, linkWhatsappTexto } from "@/lib/links";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/agenda")({
  // ?cliente=<id> abre "Agendar" com a cliente pré-selecionada (vindo de Clientes › Para retorno).
  // ?dia=YYYY-MM-DD abre a visão de Dia nesse dia (vindo da ficha da cliente › Próximos).
  validateSearch: (s: Record<string, unknown>): { cliente?: string; dia?: string } => {
    const cliente = s["cliente"];
    const dia = s["dia"];
    return {
      ...(typeof cliente === "string" && cliente ? { cliente } : {}),
      ...(typeof dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dia) && somarDias(dia, 0) === dia ? { dia } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Agenda — Lunula" },
      { name: "description", content: "Agendamentos do dia e da semana." },
      { property: "og:title", content: "Agenda — Lunula" },
      { property: "og:description", content: "Agendamentos do dia e da semana." },
    ],
  }),
  component: Page,
});

const STATUS: Record<Status, { label: string; badge: string; borda: string }> = {
  agendado: { label: "Agendado", badge: "bg-sky-100 text-sky-800", borda: "border-l-sky-400" },
  realizado: { label: "Realizado", badge: "bg-emerald-100 text-emerald-800", borda: "border-l-emerald-500" },
  cancelado: { label: "Cancelado", badge: "bg-zinc-200 text-zinc-700", borda: "border-l-zinc-400" },
  faltou: { label: "Faltou", badge: "bg-amber-100 text-amber-800", borda: "border-l-amber-500" },
};

const ativo = (a: Atendimento) => STATUS_ATIVOS.includes(a.status);
const intervalo = (a: Atendimento) =>
  a.hora ? `${horaHM(a.hora)}–${horaDeMinutos(minutos(a.hora) + a.duracao_min)}` : "Sem horário";

/** Lista ou grade na Agenda do dia: lembrado neste aparelho (começa na lista). */
const CHAVE_GRADE = "lunula.agenda.grade";
const lerGrade = () => {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(CHAVE_GRADE) === "1";
  } catch {
    return false;
  }
};

function Page() {
  const hoje = hojeISO();
  const [dia, setDia] = useState(hoje);
  const [visao, setVisao] = useState<"dia" | "mes">("dia");
  const inicio = inicioSemana(dia);
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));
  const mes = dia.slice(0, 7);
  const grade = gradeMes(mes);
  // Uma consulta só: a semana na visão de Dia, a grade inteira (com semanas parciais) na de Mês.
  const { data: semana = [], isLoading } = useAgenda(
    visao === "mes" ? grade[0]! : inicio,
    visao === "mes" ? grade[grade.length - 1]! : dias[6]!,
  );
  // Sem a tabela (SQL ainda não aplicado) a consulta falha e a agenda segue sem bloqueios.
  const { data: bloqueios = [] } = useBloqueios(
    visao === "mes" ? grade[0]! : inicio,
    visao === "mes" ? grade[grade.length - 1]! : dias[6]!,
  );
  const [bloqueioAberto, setBloqueioAberto] = useState<Bloqueio | null>(null);
  // Visão Mês: o mês anterior (para comparar) e as despesas do mês (para o lucro previsto).
  const mesAnterior = somarDias(`${mes}-01`, -1).slice(0, 7);
  const { data: valoresAnterior, isLoading: carregandoAnterior } = useValoresDoMes(mesAnterior, visao === "mes");
  const { data: despesasMes = [] } = useDespesas(mes, visao === "mes");
  const { data: cfg } = useConfig();
  const { data: clientes = [] } = useClientes();
  const qc = useQueryClient();
  const { data: series } = useMembrosSeries(semana.flatMap((a) => (a.serie_id ? [a.serie_id] : [])));
  const membrosDe = (a: Atendimento) => (a.serie_id ? series?.get(a.serie_id) ?? [] : []);
  // Cancelar com escolha: série (só este / este e os próximos) e/ou o que fazer com o sinal.
  // `cancelando` fica com o último aberto, para o diálogo não esvaziar enquanto fecha.
  const [cancelando, setCancelando] = useState<Atendimento | null>(null);
  const [cancelarAberto, setCancelarAberto] = useState(false);
  const [destinoSinal, setDestinoSinal] = useState<"ficar" | "devolver" | null>(null);
  const [sinalDe, setSinalDe] = useState<Atendimento | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  // Hora tocada num vão da grade (vale só para o próximo Agendar).
  const [horaEscolhida, setHoraEscolhida] = useState<string | null>(null);
  const [emGrade, setEmGrade] = useState(lerGrade);
  const mudarGrade = (v: boolean) => {
    setEmGrade(v);
    try {
      window.localStorage.setItem(CHAVE_GRADE, v ? "1" : "0");
    } catch {
      // Sem armazenamento (modo privado): vale só enquanto a tela estiver aberta.
    }
  };
  const [serieInicial, setSerieInicial] = useState(false);
  const [editing, setEditing] = useState<Atendimento | null>(null);
  const [acoes, setAcoes] = useState<Atendimento | null>(null);
  const [concluir, setConcluir] = useState<Atendimento | null>(null);
  const [editRealizado, setEditRealizado] = useState<Atendimento | null>(null);
  const [clienteInicial, setClienteInicial] = useState<string>();
  const { cliente: clienteBusca, dia: diaBusca } = Route.useSearch();
  const navigate = Route.useNavigate();

  useEffect(() => {
    if (!clienteBusca && !diaBusca) return;
    if (diaBusca) {
      setDia(diaBusca);
      setVisao("dia");
    }
    if (clienteBusca) {
      setClienteInicial(clienteBusca);
      setEditing(null);
      setSerieInicial(false);
      setFormOpen(true);
    }
    // Limpa a URL para não reaplicar ao recarregar.
    navigate({ search: {}, replace: true });
  }, [clienteBusca, diaBusca, navigate]);

  const comAgenda = new Set(semana.filter(ativo).map((a) => a.data));
  const ativosPorDia = new Map<string, number>();
  for (const a of semana.filter(ativo)) ativosPorDia.set(a.data, (ativosPorDia.get(a.data) ?? 0) + 1);
  // Rendimento do mês: concluído + agendado (faltas e cancelados fora), valor de cada dia e comparação.
  const valorPorDia = totaisPorDia(semana);
  const rendimento = rendimentoDoMes(semana, mes);
  const anterior = valoresAnterior && !carregandoAnterior ? { mes: mesAnterior, total: totalDoMes(valoresAnterior, mesAnterior) } : null;
  const doDia = semana.filter((a) => a.data === dia);
  // Bloqueios: por dia (cadeado na semana e no mês), os do dia aberto e quem ficou dentro deles.
  const bloqPorDia = new Map<string, { diaTodo: boolean }>();
  for (const b of bloqueios) bloqPorDia.set(b.data, { diaTodo: (bloqPorDia.get(b.data)?.diaTodo ?? false) || diaInteiro(b) });
  const bloqDoDia = bloqueios.filter((b) => b.data === dia);
  const bloqDiaTodo = bloqDoDia.filter(diaInteiro);
  const noBloqueio = (a: Atendimento) =>
    a.status === "agendado" ? bloqueioQueImpede(bloqueios, { data: a.data, hora: a.hora, duracao: a.duracao_min }) : null;
  // Na lista do dia, bloqueios com horário entram na ordem da hora (antes de quem começa junto).
  const linhas: ({ tipo: "b"; b: Bloqueio; chave: string } | { tipo: "a"; a: Atendimento; chave: string })[] = [
    ...bloqDoDia.filter((b) => !diaInteiro(b)).map((b) => ({ tipo: "b" as const, b, chave: horaHM(b.hora_inicio) })),
    ...doDia.map((a) => ({ tipo: "a" as const, a, chave: a.hora ? horaHM(a.hora) : "99:99" })),
  ].sort((x, y) => x.chave.localeCompare(y.chave));

  const inicioExp = horaHM(cfg?.hora_inicio) || "08:00";
  const fimExp = horaHM(cfg?.hora_fim) || "19:00";
  // Sugere o fim do último agendamento ativo do dia (hoje: nunca antes de agora, arredondado a 15 min),
  // pulando horários bloqueados, se ainda couber no expediente.
  const agoraArredondado = dia === hoje ? Math.ceil(minutos(horaAgora()) / 15) * 15 : 0;
  const ultimoFim = pularBloqueios(
    Math.max(
      ...doDia.filter((a) => ativo(a) && a.hora).map((a) => minutos(a.hora!) + a.duracao_min),
      minutos(inicioExp),
      agoraArredondado,
    ),
    bloqDoDia,
  );
  const horaSugerida = horaDeMinutos(ultimoFim < minutos(fimExp) ? ultimoFim : pularBloqueios(minutos(inicioExp), bloqDoDia));

  const abrir = (url: string) => window.open(url, "_blank", "noopener,noreferrer");

  /** Abre o WhatsApp com o lembrete e marca "Lembrete enviado" (a cliente ainda vai responder). */
  async function confirmarWhatsapp(a: Atendimento) {
    const cliente = clientes.find((c) => c.id === a.cliente_id);
    const url = linkWhatsapp({
      telefone: cliente?.telefone,
      cliente: a.clientes?.nome ?? cliente?.nome ?? "",
      servicos: a.itens.map((i) => i.nome),
      data: a.data,
      hora: a.hora,
      hoje,
    });
    if (!url) return void toast.error("Cliente sem telefone válido");
    // Abre antes de gravar: depois de um await o navegador bloqueia a nova aba.
    abrir(url);
    if (!temConfirmacaoNoBanco(a)) return;
    // Instante (não "hoje"): o banco guarda timestamptz e a tela mostra no fuso do salão.
    const { error } = await supabase.from("atendimentos").update({ lembrete_enviado_em: new Date().toISOString() }).eq("id", a.id);
    if (error) return void toast.error(mensagemErro(error, "Não foi possível marcar o lembrete como enviado."));
    setAcoes(null);
    qc.invalidateQueries({ queryKey: ["atendimentos"] });
    if (estadoConfirmacao(a) !== "confirmado") {
      toast.success("Lembrete enviado", { description: "Quando ela responder, toque no selo “Lembrete enviado” para marcar Confirmado." });
    }
  }

  /** A cliente respondeu: marca (ou desmarca) Confirmado, com Desfazer. */
  async function marcarConfirmado(a: Atendimento, confirmou: boolean) {
    const antes = a.confirmado_em ?? null;
    const { error } = await supabase
      .from("atendimentos")
      .update({ confirmado_em: confirmou ? new Date().toISOString() : null })
      .eq("id", a.id);
    if (error) return void toast.error(mensagemErro(error, "Não foi possível salvar."));
    setAcoes(null);
    qc.invalidateQueries({ queryKey: ["atendimentos"] });
    toast.success(confirmou ? `${a.clientes?.nome ?? "Cliente"} confirmou ✓✓` : "Confirmação desmarcada", {
      action: {
        label: "Desfazer",
        onClick: async () => {
          const { error: e } = await supabase.from("atendimentos").update({ confirmado_em: antes }).eq("id", a.id);
          if (e) return void toast.error("Não foi possível desfazer.");
          qc.invalidateQueries({ queryKey: ["atendimentos"] });
        },
      },
    });
  }

  function cobrarSinal(a: Atendimento) {
    const cliente = clientes.find((c) => c.id === a.cliente_id);
    const padrao = Number(cfg?.sinal_padrao);
    const url = linkWhatsappTexto(
      cliente?.telefone,
      mensagemCobrarSinal({
        cliente: a.clientes?.nome ?? cliente?.nome ?? "",
        data: a.data,
        hora: a.hora,
        valor: padrao > 0 ? padrao : null,
        chavePix: cfg?.chave_pix ?? null,
      }),
    );
    if (!url) return void toast.error("Cliente sem telefone válido");
    abrir(url);
  }

  /** Falta ou cancelamento: o sinal que tinha ficado volta para a cliente (sai da divisão). */
  async function devolverSinal(a: Atendimento) {
    if (mudandoStatus) return;
    setMudandoStatus(true);
    const { error } = await supabase.from("atendimentos").update({ sinal_devolvido_em: hoje }).eq("id", a.id);
    setMudandoStatus(false);
    if (error) return void toast.error(mensagemErro(error, "Não foi possível salvar."));
    setAcoes(null);
    qc.invalidateQueries({ queryKey: ["atendimentos"] });
    toast.success("Sinal devolvido · saiu da divisão", {
      action: {
        label: "Desfazer",
        onClick: async () => {
          const { error: e } = await supabase.from("atendimentos").update({ sinal_devolvido_em: null }).eq("id", a.id);
          if (e) return void toast.error("Não foi possível desfazer.");
          qc.invalidateQueries({ queryKey: ["atendimentos"] });
        },
      },
    });
  }

  function adicionarGoogleAgenda(a: Atendimento) {
    // Só observações do agendamento; nada da anamnese vai para o Google.
    const url = linkGoogleAgenda({
      servico: nomesItens(a.itens),
      cliente: a.clientes?.nome ?? "—",
      data: a.data,
      hora: a.hora,
      duracaoMin: a.duracao_min,
      observacoes: a.observacoes,
    });
    if (!url) return void toast.error("Agendamento sem horário");
    abrir(url);
  }

  const [mudandoStatus, setMudandoStatus] = useState(false);

  /**
   * Muda o status de `a` (e de `outros`, na mesma situação). `devolver`: ids cujo sinal volta para a
   * cliente junto (cancelamento). O Desfazer volta exatamente esses ids (e o sinal).
   */
  async function mudarStatus(a: Atendimento, status: Status, msg: string, outros: string[] = [], devolver: string[] = []) {
    if (mudandoStatus) return;
    setMudandoStatus(true);
    const ids = [a.id, ...outros];
    const comDevolucao = ids.filter((id) => devolver.includes(id));
    const semDevolucao = ids.filter((id) => !devolver.includes(id));
    // Duas atualizações só quando há sinal devolvido e também agendamento sem sinal.
    const atualizar = async (st: Status, devolvidoEm: string | null) => {
      if (comDevolucao.length > 0) {
        const patch: TablesUpdate<"atendimentos"> & { status: Status } = { status: st, sinal_devolvido_em: devolvidoEm };
        const { error } = await supabase.from("atendimentos").update(patch).in("id", comDevolucao);
        if (error) return error;
      }
      if (semDevolucao.length > 0) {
        const patch: TablesUpdate<"atendimentos"> & { status: Status } = { status: st };
        const { error } = await supabase.from("atendimentos").update(patch).in("id", semDevolucao);
        if (error) return error;
      }
      return null;
    };
    const error = await atualizar(status, hoje);
    setMudandoStatus(false);
    if (error) {
      qc.invalidateQueries({ queryKey: ["atendimentos"] });
      return void toast.error(mensagemErro(error, "Não foi possível salvar."));
    }
    setAcoes(null);
    setCancelarAberto(false);
    qc.invalidateQueries({ queryKey: ["atendimentos"] });
    toast.success(msg, {
      action: {
        label: "Desfazer",
        onClick: async () => {
          const e = await atualizar(a.status, null);
          if (e) return void toast.error("Não foi possível desfazer.");
          qc.invalidateQueries({ queryKey: ["atendimentos"] });
        },
      },
    });
    // Voltar para agendado não é barrado pelo bloqueio (o horário já era dele), mas avisa.
    const b = status === "agendado" ? bloqueioQueImpede(bloqueios, { data: a.data, hora: a.hora, duracao: a.duracao_min }) : null;
    if (b) toast.warning(`Fica dentro de um bloqueio (${horarioDoBloqueio(b)} · ${tituloBloqueio(b)}). Remarque se precisar.`);
  }

  return (
    <>
      <PageHeader title="Agenda">
        <Button variant="outline" className="h-11 rounded-xl" onClick={() => setDia(hoje)}>Hoje</Button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-2 px-5 pb-3" role="group" aria-label="Visão da agenda">
        {(["dia", "mes"] as const).map((v) => (
          <Button
            key={v}
            type="button"
            variant={visao === v ? "default" : "outline"}
            className="h-11 rounded-xl text-base"
            aria-pressed={visao === v}
            onClick={() => setVisao(v)}
          >
            {v === "dia" ? "Dia" : "Mês"}
          </Button>
        ))}
      </div>

      {visao === "mes" ? (
        <div className="px-2">
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" className="size-11 shrink-0 px-0" aria-label="Mês anterior" onClick={() => setDia(`${somarDias(`${mes}-01`, -1).slice(0, 7)}-01`)}>
              <ChevronLeft className="size-6" />
            </Button>
            <h2 className="text-xl">{mesAno(mes)}</h2>
            <Button variant="ghost" className="size-11 shrink-0 px-0" aria-label="Próximo mês" onClick={() => setDia(proximoMes(mes))}>
              <ChevronRight className="size-6" />
            </Button>
          </div>
          <div aria-hidden className="grid grid-cols-7 gap-1 px-1 pt-2 text-center text-[11px] uppercase tracking-wide text-muted-foreground">
            {grade.slice(0, 7).map((d) => <div key={d}>{diaSemanaCurto(d)}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1 px-1 pt-1">
            {grade.map((d) => {
              const n = ativosPorDia.get(d) ?? 0;
              const v = valorPorDia.get(d) ?? 0;
              const foraDoMes = !d.startsWith(mes);
              const bl = bloqPorDia.get(d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => { setDia(d); setVisao("dia"); }}
                  aria-label={`${diaPorExtenso(d)}${d === hoje ? " (hoje)" : ""}, ${plural(n, "agendamento", "agendamentos")}${v > 0 ? `, ${brl(v)}` : ""}${bl ? (bl.diaTodo ? ", dia bloqueado" : ", com horário bloqueado") : ""}`}
                  className={cn(
                    "flex h-[4.5rem] flex-col items-center justify-start gap-1 rounded-xl pt-1.5 active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    foraDoMes && "text-muted-foreground/60",
                    d === hoje && "bg-secondary font-semibold text-primary ring-1 ring-primary",
                    bl?.diaTodo && "bg-muted bg-hachura",
                  )}
                >
                  <span className="text-base leading-tight">{diaDoMes(d)}</span>
                  {(n > 0 || bl) && (
                    <span className="flex items-center gap-0.5">
                      {n > 0 && (
                        <span
                          className={cn(
                            "min-w-6 rounded-full px-1.5 text-xs font-semibold leading-5 tabular-nums",
                            foraDoMes ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground",
                          )}
                        >
                          {n}
                        </span>
                      )}
                      {bl && <Lock className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={2.5} aria-hidden />}
                    </span>
                  )}
                  {v > 0 && (
                    <span aria-hidden className={cn("text-[11px] font-semibold leading-none tabular-nums", foraDoMes ? "text-muted-foreground/60" : "text-muted-foreground")}>
                      {valorCurto(v)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {isLoading ? <Empty>Carregando...</Empty> : (
            <div className="px-1">
              <ResumoDoMes
                mes={mes}
                rendimento={rendimento}
                anterior={anterior}
                despesas={resumoDespesas(despesasMes).total}
                esquecidos={agendadosEsquecidos(semana, mes, hoje)}
                dona={cfg?.nome_dona ?? "Simone"}
                onAbrirDia={(d) => { setDia(d); setVisao("dia"); }}
              />
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1 px-2">
            <Button variant="ghost" className="h-16 w-11 shrink-0 px-0" aria-label="Semana anterior" onClick={() => setDia(somarDias(dia, -7))}>
              <ChevronLeft className="size-6" />
            </Button>
            <div className="grid flex-1 grid-cols-7 gap-1">
              {dias.map((d) => {
                const sel = d === dia;
                const bl = bloqPorDia.get(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDia(d)}
                    aria-pressed={sel}
                    aria-label={`${diaPorExtenso(d)}${d === hoje ? " (hoje)" : ""}${comAgenda.has(d) ? ", com agendamentos" : ""}${bl ? (bl.diaTodo ? ", dia bloqueado" : ", com horário bloqueado") : ""}`}
                    className={cn(
                      "flex h-16 flex-col items-center justify-center rounded-xl transition-transform duration-150 ease-out active:scale-[0.96] motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      sel ? "bg-primary text-primary-foreground shadow-soft" : "active:bg-muted",
                      d === hoje && !sel && "bg-secondary font-semibold text-primary ring-1 ring-primary",
                    )}
                  >
                    <span className="text-[11px] uppercase tracking-wide">{diaSemanaCurto(d)}</span>
                    <span className="text-lg font-semibold leading-tight">{diaDoMes(d)}</span>
                    <span aria-hidden className="mt-0.5 flex h-2.5 items-center justify-center gap-0.5">
                      {comAgenda.has(d) && <span className={cn("size-1.5 rounded-full", sel ? "bg-primary-foreground" : "bg-primary")} />}
                      {bl && <Lock className={cn("size-2.5", sel ? "text-primary-foreground" : "text-muted-foreground")} strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
            <Button variant="ghost" className="h-16 w-11 shrink-0 px-0" aria-label="Próxima semana" onClick={() => setDia(somarDias(dia, 7))}>
              <ChevronRight className="size-6" />
            </Button>
          </div>

          <div className="space-y-4 px-5 pt-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-xl">{diaPorExtenso(dia)}</h2>
              <span className="shrink-0 text-sm text-muted-foreground">{inicioExp}–{fimExp}</span>
            </div>
            {bloqDiaTodo.map((b) => <FaixaDiaBloqueado key={b.id} b={b} onClick={() => setBloqueioAberto(b)} />)}
            <Button size="xl" onClick={() => { setEditing(null); setClienteInicial(undefined); setSerieInicial(false); setFormOpen(true); }}>
              <Plus /> Agendar
            </Button>

            {!isLoading && <PainelDoDia dia={dia} atendimentos={doDia} dona={cfg?.nome_dona ?? "Simone"} />}

            {!isLoading && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-2.5">
                <label htmlFor="ver-grade" className="flex min-w-0 items-center gap-2">
                  <CalendarClock className="size-5 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0">
                    <span className="block font-semibold">Ver em grade</span>
                    <span className="block text-xs text-muted-foreground">Mostra os horários livres do dia</span>
                  </span>
                </label>
                <Switch id="ver-grade" checked={emGrade} onCheckedChange={mudarGrade} />
              </div>
            )}

            {isLoading ? <Empty>Carregando...</Empty> : emGrade ? (
              <>
                {/* Sem horário não tem lugar na grade: fica em cima, como na lista. */}
                {doDia.filter((a) => ativo(a) && !a.hora).map((a) => (
                  <CartaoAgendamento
                    key={a.id}
                    a={a}
                    membros={membrosDe(a)}
                    dona={cfg?.nome_dona ?? "Simone"}
                    bloqueio={noBloqueio(a)}
                    hoje={hoje}
                    onClick={() => setAcoes(a)}
                    onSinal={temSinalNoBanco(a) ? () => setSinalDe(a) : null}
                    onConfirmar={() => void marcarConfirmado(a, true)}
                  />
                ))}
                <GradeDoDia
                  dia={dia}
                  hoje={hoje}
                  expediente={{ inicio: inicioExp, fim: fimExp }}
                  atendimentos={doDia.filter((a) => (ativo(a) || a.status === "faltou") && a.hora)}
                  bloqueios={bloqDoDia}
                  onAbrir={setAcoes}
                  onBloqueio={setBloqueioAberto}
                  onAgendar={(h) => {
                    setHoraEscolhida(h);
                    setEditing(null);
                    setClienteInicial(undefined);
                    setSerieInicial(false);
                    setFormOpen(true);
                  }}
                />
              </>
            ) : linhas.length === 0 ? (
              bloqDiaTodo.length > 0 ? null : (
                <div className="flex flex-col items-center gap-2 rounded-2xl bg-rose-gradient px-5 py-10 text-center">
                  <CalendarDays className="size-8 text-primary" aria-hidden />
                  <p className="font-semibold">Dia livre por enquanto</p>
                  <p className="text-sm text-muted-foreground">Toque em “Agendar” para marcar uma cliente ou bloquear um horário.</p>
                </div>
              )
            ) : (
              <ul className="space-y-3">
                {linhas.map((l) => l.tipo === "b" ? (
                  <li key={l.b.id}>
                    <CartaoBloqueio b={l.b} onClick={() => setBloqueioAberto(l.b)} />
                  </li>
                ) : (
                  <li key={l.a.id}>
                    <CartaoAgendamento
                      a={l.a}
                      membros={membrosDe(l.a)}
                      dona={cfg?.nome_dona ?? "Simone"}
                      bloqueio={noBloqueio(l.a)}
                      hoje={hoje}
                      onClick={() => setAcoes(l.a)}
                      onSinal={temSinalNoBanco(l.a) ? () => setSinalDe(l.a) : null}
                      onConfirmar={() => void marcarConfirmado(l.a, true)}
                    />
                  </li>
                ))}
              </ul>
            )}

          </div>
        </>
      )}

      <Drawer open={!!acoes} onOpenChange={(o) => !o && setAcoes(null)}>
        <DrawerContent className="max-h-[92vh]">
          {acoes && (
            <>
              <DrawerHeader className="text-left">
                <DrawerTitle className="font-display text-2xl">{acoes.clientes?.nome ?? "—"}</DrawerTitle>
                <DrawerDescription>
                  {diaPorExtenso(acoes.data)} · {intervalo(acoes)} · {nomesItens(acoes.itens)} · {brl(acoes.valor_bruto)}
                </DrawerDescription>
              </DrawerHeader>
              <div className="space-y-3 overflow-y-auto px-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
                <QuadroSerie a={acoes} membros={membrosDe(acoes)} />
                {(() => {
                  const b = noBloqueio(acoes);
                  return b ? (
                    <p className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                      <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
                      Ficou dentro de um bloqueio ({horarioDoBloqueio(b)} · {tituloBloqueio(b)}). Remarque se precisar.
                    </p>
                  ) : null;
                })()}
                {acoes.status === "agendado" && <AvisoSaude cliente={clientes.find((c) => c.id === acoes.cliente_id)} />}
                {acoes.status === "agendado" && (
                  <>
                    <Button size="xl" onClick={() => { setConcluir(acoes); setAcoes(null); }}><Check /> Concluir</Button>
                    <Button size="xl" variant="secondary" onClick={() => { setEditing(acoes); setSerieInicial(false); setAcoes(null); setFormOpen(true); }}><Pencil /> Editar</Button>
                    {proximosDaSerie(acoes.data, membrosDe(acoes)).length > 0 && (
                      <Button size="xl" variant="secondary" onClick={() => { setEditing(acoes); setSerieInicial(true); setAcoes(null); setFormOpen(true); }}>
                        <Repeat /> Remarcar este e os próximos
                      </Button>
                    )}
                    {temSinalNoBanco(acoes) && (
                      <QuadroSinal
                        a={acoes}
                        dona={cfg?.nome_dona ?? "Simone"}
                        onRegistrar={() => { setSinalDe(acoes); setAcoes(null); }}
                        onCobrar={() => cobrarSinal(acoes)}
                      />
                    )}
                    {temConfirmacaoNoBanco(acoes) ? (
                      <QuadroConfirmacao
                        a={acoes}
                        onEnviar={() => void confirmarWhatsapp(acoes)}
                        onConfirmar={(sim) => void marcarConfirmado(acoes, sim)}
                      />
                    ) : (
                      <Button size="xl" variant="outline" onClick={() => void confirmarWhatsapp(acoes)}><MessageCircle /> Confirmar por WhatsApp</Button>
                    )}
                    <Button size="xl" variant="outline" onClick={() => adicionarGoogleAgenda(acoes)}><CalendarPlus /> Adicionar ao Google Agenda</Button>
                    <div className="grid grid-cols-2 gap-3">
                      <Button
                        variant="outline"
                        className="h-14 rounded-2xl text-base"
                        disabled={mudandoStatus}
                        onClick={() => {
                          const s = sinalAtivo(acoes);
                          void mudarStatus(acoes, "faltou", s ? `Marcado como falta · o sinal de ${brl(s.valor)} fica e entra na divisão` : "Marcado como falta");
                        }}
                      >
                        <UserX /> Faltou
                      </Button>
                      <Button
                        variant="outline"
                        className="h-14 rounded-2xl text-base text-destructive"
                        disabled={mudandoStatus}
                        onClick={() => {
                          const proximos = proximosDaSerie(acoes.data, membrosDe(acoes));
                          if (proximos.length === 0 && !sinalAtivo(acoes)) return void mudarStatus(acoes, "cancelado", "Agendamento cancelado");
                          setDestinoSinal(null);
                          setCancelando(acoes);
                          setCancelarAberto(true);
                        }}
                      >
                        <Ban /> Cancelar
                      </Button>
                    </div>
                  </>
                )}
                {(acoes.status === "cancelado" || acoes.status === "faltou") && (
                  <>
                    {(() => {
                      const retido = sinalRetido(acoes);
                      return retido ? (
                        <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                          <p className="flex items-center gap-2 font-semibold">
                            <HandCoins className="size-4 shrink-0" aria-hidden /> Sinal retido · {brl(retido.valor)}
                          </p>
                          <p>Ficou com {retido.recebedor === "ana" ? "a Ana" : `a ${cfg?.nome_dona ?? "Simone"}`} e entra na divisão do dia.</p>
                          <Button variant="outline" className="h-11 w-full rounded-xl bg-card text-base" disabled={mudandoStatus} onClick={() => devolverSinal(acoes)}>
                            <Undo2 /> Devolver para a cliente
                          </Button>
                        </div>
                      ) : null;
                    })()}
                    <NotaSinalDevolvido a={acoes} />
                    <Button size="xl" disabled={mudandoStatus} onClick={() => mudarStatus(acoes, "agendado", "Voltou para agendado")}><RotateCcw /> Voltar para agendado</Button>
                    <Button size="xl" variant="secondary" onClick={() => { setEditing(acoes); setSerieInicial(false); setAcoes(null); setFormOpen(true); }}><Pencil /> Editar</Button>
                  </>
                )}
                {acoes.status === "realizado" && (
                  <>
                    {(() => {
                      const s = sinalAtivo(acoes);
                      return s ? (
                        <p className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2.5 text-sm text-muted-foreground">
                          <BadgeCheck className="size-4 shrink-0" aria-hidden />
                          Sinal de {brl(s.valor)} ({formaLabel(s.forma)}) já entrou no pagamento.
                        </p>
                      ) : null;
                    })()}
                    <Button size="xl" variant="secondary" onClick={() => { setEditRealizado(acoes); setAcoes(null); }}><Pencil /> Editar atendimento</Button>
                    <Button size="xl" variant="outline" disabled={mudandoStatus} onClick={() => mudarStatus(acoes, "agendado", "Voltou para agendado")}><RotateCcw /> Voltar para agendado</Button>
                  </>
                )}
              </div>
            </>
          )}
        </DrawerContent>
      </Drawer>

      <AlertDialog open={cancelarAberto} onOpenChange={(o) => !o && !mudandoStatus && setCancelarAberto(false)}>
        <AlertDialogContent>
          {cancelando && (() => {
            const proximos = proximosDaSerie(cancelando.data, membrosDe(cancelando));
            const sinalEste = sinalAtivo(cancelando);
            const proximosComSinal = proximos.filter((m) => sinalAtivo(m)).length;
            const escolher = !!sinalEste || proximosComSinal > 0;
            const ddmm = `${cancelando.data.slice(8, 10)}/${cancelando.data.slice(5, 7)}`;
            const cancelar = (outros: Membro[]) => {
              const todos: (CamposSinal & { id: string })[] = [cancelando, ...outros];
              const comSinal = todos.filter((x) => sinalAtivo(x));
              const valor = comSinal.reduce((soma, x) => soma + (sinalAtivo(x)?.valor ?? 0), 0);
              const base = outros.length > 0 ? plural(outros.length + 1, "agendamento cancelado", "agendamentos cancelados") : "Agendamento cancelado";
              const msg =
                comSinal.length === 0 ? base
                  : destinoSinal === "devolver" ? `${base} · sinal devolvido`
                    : `${base} · o sinal de ${brl(valor)} fica e entra na divisão`;
              void mudarStatus(cancelando, "cancelado", msg, outros.map((m) => m.id), destinoSinal === "devolver" ? comSinal.map((x) => x.id) : []);
            };
            return (
              <>
                <AlertDialogHeader>
                  <AlertDialogTitle>Cancelar agendamento?</AlertDialogTitle>
                  <AlertDialogDescription>
                    {proximos.length > 0 ? "Este horário faz parte de uma série. Concluídos e datas anteriores não mudam." : null}
                    {proximos.length > 0 && escolher ? " " : null}
                    {sinalEste
                      ? `A cliente mandou sinal de ${brl(sinalEste.valor)} para este horário${proximosComSinal > 0 ? ` (e há sinal em ${plural(proximosComSinal, "dos próximos", "dos próximos")})` : ""}.`
                      : proximosComSinal > 0 ? `Há sinal pago em ${plural(proximosComSinal, "dos próximos", "dos próximos")}.` : null}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                {escolher && (
                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-semibold">O que fazer com o sinal?</legend>
                    <div className="grid gap-2" role="radiogroup" aria-label="O que fazer com o sinal">
                      {([
                        ["ficar", "Fica com a Ana", "Entra na divisão, como numa falta."],
                        ["devolver", "Devolver para a cliente", "Fica só a anotação, fora da divisão."],
                      ] as const).map(([v, titulo, desc]) => (
                        <button
                          key={v}
                          type="button"
                          role="radio"
                          aria-checked={destinoSinal === v}
                          onClick={() => setDestinoSinal(v)}
                          className={cn(
                            "rounded-xl border px-3 py-2.5 text-left transition-[transform,background-color] duration-150 ease-out active:scale-[0.98] motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                            destinoSinal === v ? "border-primary bg-secondary" : "bg-card",
                          )}
                        >
                          <span className="block font-semibold">{titulo}</span>
                          <span className="block text-sm text-muted-foreground">{desc}</span>
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )}
                <div className="grid gap-2">
                  {proximos.length > 0 ? (
                    <>
                      <Button
                        variant="outline"
                        className="h-12 rounded-xl text-base text-destructive"
                        disabled={mudandoStatus || (!!sinalEste && !destinoSinal)}
                        onClick={() => cancelar([])}
                      >
                        Só este ({ddmm})
                      </Button>
                      <Button
                        variant="outline"
                        className="h-12 rounded-xl text-base text-destructive"
                        disabled={mudandoStatus || (escolher && !destinoSinal)}
                        onClick={() => cancelar(proximos)}
                      >
                        Este e os próximos ({proximos.length + 1})
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="outline"
                      className="h-12 rounded-xl text-base text-destructive"
                      disabled={mudandoStatus || !destinoSinal}
                      onClick={() => cancelar([])}
                    >
                      Cancelar agendamento
                    </Button>
                  )}
                  {escolher && !destinoSinal && <p className="text-center text-xs text-muted-foreground">Escolha o que fazer com o sinal para continuar.</p>}
                </div>
              </>
            );
          })()}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mudandoStatus}>Voltar</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AgendaForm
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setHoraEscolhida(null);
        }}
        editing={editing}
        dia={dia}
        horaSugerida={horaEscolhida ?? horaSugerida}
        clienteInicial={clienteInicial}
        serieInicial={serieInicial}
      />
      <BloqueioAcoes bloqueio={bloqueioAberto} onClose={() => setBloqueioAberto(null)} agendamentos={semana} />
      <ConcluirForm atendimento={concluir} onClose={() => setConcluir(null)} />
      <SinalDrawer atendimento={sinalDe} onClose={() => setSinalDe(null)} />
      <AtendimentoForm open={!!editRealizado} onOpenChange={(o) => !o && setEditRealizado(null)} editing={editRealizado} />
    </>
  );
}

/** Cartão de um agendamento na lista do dia. */
function CartaoAgendamento({
  a, membros, dona, bloqueio, hoje, onClick, onSinal, onConfirmar,
}: {
  a: Atendimento;
  membros: Membro[];
  dona: string;
  /** Bloqueio em que este agendado ficou (marcado antes do bloqueio). */
  bloqueio: Bloqueio | null;
  hoje: string;
  onClick: () => void;
  /** Registrar ou editar o sinal direto do cartão; null antes do SQL do sinal. */
  onSinal: (() => void) | null;
  /** Tocar em "Lembrete enviado" marca que a cliente confirmou. */
  onConfirmar: () => void;
}) {
  const recebedores = a.status === "realizado" ? recebedoresLabel(a.pagamentos, dona) : "";
  const sinal = a.status === "agendado" ? sinalAtivo(a) : null;
  const retido = sinalRetido(a);
  const devolvido = a.status !== "realizado" ? sinalDevolvido(a) : null;
  const nome = a.clientes?.nome ?? "—";
  // Linha do sinal embaixo dos serviços: selo pago (toca para editar) ou "Registrar sinal" (de hoje em diante).
  const linhaSinal = !onSinal ? null : sinal ? "pago" : a.status === "agendado" && a.data >= hoje ? "registrar" : null;
  const confirmacao = estadoConfirmacao(a);
  const temLinha = !!linhaSinal || !!confirmacao;
  return (
    // O cartão é um bloco com dois botões irmãos (abrir as ações e o sinal): botão dentro de botão não é válido.
    <div
      className={cn(
        "rounded-2xl border border-l-4 bg-card transition-transform duration-150 ease-out has-[.cartao-principal:active]:scale-[0.98] motion-reduce:transform-none",
        STATUS[a.status].borda,
        !ativo(a) && "opacity-50",
      )}
    >
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "cartao-principal w-full rounded-2xl px-4 pt-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          temLinha ? "pb-2" : "pb-3",
        )}
      >
        <div className="flex items-center gap-2">
          <span className="font-semibold tabular-nums">{intervalo(a)}</span>
          <SeloSerie a={a} membros={membros} />
          <span className={cn("ml-auto shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS[a.status].badge)}>
            {STATUS[a.status].label}
          </span>
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-3">
          <span className={cn("min-w-0 truncate text-lg font-semibold", !ativo(a) && "line-through")}>
            {a.clientes?.nome ?? "—"}
          </span>
          <span className="shrink-0 font-semibold tabular-nums">{brl(a.valor_bruto)}</span>
        </div>
        <div className="line-clamp-2 text-sm text-muted-foreground">{nomesItens(a.itens)}</div>
        {recebedores && (
          <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <span aria-hidden className="size-2 rounded-[3px] bg-parte-dona" />
            {recebedores}
          </div>
        )}
        {((sinal && !linhaSinal) || retido || devolvido || bloqueio) && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {sinal && !linhaSinal && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-300 tabular-nums">
                Sinal <Check className="size-3 shrink-0" strokeWidth={3} aria-hidden /><span className="sr-only">pago,</span> {brl(sinal.valor)} · {formaLabel(sinal.forma)}
              </span>
            )}
            {retido && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-400 tabular-nums">
                <HandCoins className="size-3 shrink-0" aria-hidden /> Sinal retido {brl(retido.valor)}
              </span>
            )}
            {devolvido && (
              <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-300">
                <Undo2 className="size-3 shrink-0" aria-hidden /> Sinal devolvido
              </span>
            )}
            {bloqueio && (
              <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-500">
                <Lock className="size-3 shrink-0" aria-hidden />
                <span className="truncate">No bloqueio · {tituloBloqueio(bloqueio)}</span>
              </span>
            )}
          </div>
        )}
      </button>
      {temLinha && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
          {linhaSinal === "pago" && sinal ? (
            <button
              type="button"
              onClick={onSinal ?? undefined}
              aria-label={`Sinal de ${nome} pago, ${brl(sinal.valor)}, ${formaLabel(sinal.forma)}. Editar sinal`}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-300 transition-[transform,background-color] duration-150 ease-out tabular-nums active:scale-[0.97] active:bg-emerald-100 motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              Sinal <Check className="size-3 shrink-0" strokeWidth={3} aria-hidden /> {brl(sinal.valor)} · {formaLabel(sinal.forma)}
              <Pencil className="ml-0.5 size-3 shrink-0 opacity-60" aria-hidden />
            </button>
          ) : linhaSinal === "registrar" ? (
            <button
              type="button"
              onClick={onSinal ?? undefined}
              aria-label={`Registrar sinal de ${nome}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed border-primary/60 bg-primary/5 px-3.5 text-sm font-semibold text-primary transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] active:bg-primary/10 motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <HandCoins className="size-4 shrink-0" aria-hidden /> Registrar sinal
            </button>
          ) : null}
          {confirmacao === "confirmado" && (
            <span className="inline-flex h-8 items-center gap-1 rounded-full bg-violet-50 px-3 text-xs font-semibold text-violet-800 ring-1 ring-violet-300">
              <CheckCheck className="size-3.5 shrink-0" aria-hidden /> Confirmado
            </span>
          )}
          {confirmacao === "enviado" && (
            <button
              type="button"
              onClick={onConfirmar}
              aria-label={`Lembrete enviado para ${nome}. Marcar como confirmado`}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-slate-100 px-3 text-xs font-semibold text-slate-700 ring-1 ring-slate-300 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] active:bg-slate-200 motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500"
            >
              <Clock className="size-3.5 shrink-0" aria-hidden /> Lembrete enviado
              <CheckCheck className="ml-0.5 size-3.5 shrink-0 opacity-50" aria-hidden />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Sinal no agendamento: pago (com Editar) ou ainda não (Registrar / Cobrar no WhatsApp). */
function QuadroSinal({
  a, dona, onRegistrar, onCobrar,
}: {
  a: Atendimento;
  dona: string;
  onRegistrar: () => void;
  onCobrar: () => void;
}) {
  const s = sinalAtivo(a);
  if (s) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 py-1.5 pl-3 pr-1.5 text-sm text-emerald-900">
        <BadgeCheck className="size-5 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold tabular-nums">Sinal pago · {brl(s.valor)}</p>
          <p className="text-xs">
            {formaLabel(s.forma)} · {s.recebedor === "ana" ? "Ana" : dona} recebeu{s.em ? ` em ${dataBR(s.em).slice(0, 5)}` : ""}
          </p>
        </div>
        <Button variant="ghost" className="h-11 shrink-0 rounded-xl px-3 text-emerald-900" onClick={onRegistrar}>
          <Pencil /> Editar
        </Button>
      </div>
    );
  }
  const devolvido = sinalDevolvido(a);
  return (
    <div className="space-y-2 rounded-xl border bg-card p-3">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <HandCoins className="size-4 text-primary" aria-hidden /> Sinal
        {devolvido && (
          <span className="font-normal text-muted-foreground tabular-nums">
            · {brl(devolvido.valor)} devolvido em {dataBR(devolvido.em).slice(0, 5)}
          </span>
        )}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-11 rounded-xl px-2 text-sm" onClick={onRegistrar}>Registrar sinal</Button>
        <Button variant="outline" className="h-11 rounded-xl px-2 text-sm" onClick={onCobrar}>Cobrar no WhatsApp</Button>
      </div>
    </div>
  );
}

/** Confirmação na gaveta: enviar o lembrete, marcar que a cliente confirmou, reenviar ou desmarcar. */
function QuadroConfirmacao({
  a, onEnviar, onConfirmar,
}: {
  a: Atendimento;
  onEnviar: () => void;
  onConfirmar: (confirmou: boolean) => void;
}) {
  const estado = estadoConfirmacao(a);
  if (!estado) {
    return (
      <Button size="xl" variant="outline" onClick={onEnviar}>
        <MessageCircle /> Confirmar por WhatsApp
      </Button>
    );
  }
  const confirmado = estado === "confirmado";
  return (
    <div className={cn("space-y-2 rounded-xl border p-3", confirmado ? "border-violet-200 bg-violet-50 text-violet-900" : "border-slate-200 bg-slate-50 text-slate-800")}>
      <p className="flex items-center gap-2 text-sm">
        {confirmado ? <CheckCheck className="size-4 shrink-0" aria-hidden /> : <Clock className="size-4 shrink-0" aria-hidden />}
        <span>
          <span className="font-semibold">{confirmado ? "Confirmado" : "Lembrete enviado"}</span>
          <span className="tabular-nums"> · {diaHoraDoInstante(confirmado ? a.confirmado_em : a.lembrete_enviado_em)}</span>
        </span>
      </p>
      <div className="grid grid-cols-2 gap-2">
        {confirmado ? (
          <Button variant="ghost" className="h-11 rounded-xl bg-card text-sm" onClick={() => onConfirmar(false)}>
            Desmarcar
          </Button>
        ) : (
          <Button className="h-11 rounded-xl text-sm" onClick={() => onConfirmar(true)}>
            <CheckCheck /> Ela confirmou
          </Button>
        )}
        <Button variant="outline" className="h-11 rounded-xl bg-card text-sm" onClick={onEnviar}>
          <MessageCircle /> Reenviar
        </Button>
      </div>
    </div>
  );
}

/** "Sinal de R$ 30,00 devolvido em 20/12." (falta ou cancelamento). */
function NotaSinalDevolvido({ a }: { a: CamposSinal }) {
  const d = sinalDevolvido(a);
  if (!d) return null;
  return (
    <p className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2.5 text-sm text-muted-foreground tabular-nums">
      <Undo2 className="size-4 shrink-0" aria-hidden />
      Sinal de {brl(d.valor)} devolvido em {dataBR(d.em).slice(0, 5)}.
    </p>
  );
}

/** "↻ 3 de 12" no card de um agendamento em série. */
function SeloSerie({ a, membros }: { a: Atendimento; membros: Membro[] }) {
  const pos = a.serie_id ? posicaoNaSerie(a.id, membros) : null;
  if (!pos) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary tabular-nums">
      <Repeat className="size-3.5" aria-hidden />
      <span className="sr-only">Série, </span>{pos.n} de {pos.m}
    </span>
  );
}

/** Quadro "Série · a cada X dias · N de M · próxima dd/mm" nas ações do agendamento. */
function QuadroSerie({ a, membros }: { a: Atendimento; membros: Membro[] }) {
  const pos = a.serie_id ? posicaoNaSerie(a.id, membros) : null;
  if (!pos) return null;
  const cada = intervaloDaSerie(membros);
  const proxima = proximosDaSerie(a.data, membros)[0];
  return (
    <div className="flex items-center gap-2 rounded-xl bg-secondary px-3 py-2.5 text-sm text-secondary-foreground">
      <Repeat className="size-4 shrink-0 text-primary" aria-hidden />
      <span className="tabular-nums">
        Série{cada ? ` · a cada ${cada} dias` : ""} · <b>{pos.n} de {pos.m}</b>
        {proxima ? ` · próxima ${proxima.data.slice(8, 10)}/${proxima.data.slice(5, 7)}` : ""}
      </span>
    </div>
  );
}

function ConcluirForm({ atendimento, onClose }: { atendimento: Atendimento | null; onClose: () => void }) {
  const qc = useQueryClient();
  const hoje = hojeISO();
  const { data: cfg } = useConfig();
  const { data: clientes = [] } = useClientes();
  const [itens, setItens] = useState<ItemForm[]>([]);
  const [partes, setPartes] = useState<ParteForm[]>([]);
  const [saving, setSaving] = useState(false);
  const total = totaisForm(itens).valor;
  const duracao = totaisForm(itens).duracao;
  const taxas = { debito: Number(cfg?.taxa_debito ?? 0), credito: Number(cfg?.taxa_credito ?? 0) };

  // Retorno: oferecido quando a cliente não tem outro agendamento futuro.
  const cliente = clientes.find((c) => c.id === atendimento?.cliente_id);
  const { data: futuros, isLoading: carregandoFuturos } = useProximosDaCliente(atendimento?.cliente_id ?? "", hoje);
  const jaTem = (futuros ?? []).find((p) => p.id !== atendimento?.id);
  const [retorno, setRetorno] = useState(false);
  const [intervalo, setIntervalo] = useState(INTERVALO_PADRAO);
  const [vezes, setVezes] = useState(1);
  const [inicio, setInicio] = useState(hoje);
  const [horaRetorno, setHoraRetorno] = useState("");
  const [puladas, setPuladas] = useState<Set<string>>(new Set());
  const base = atendimento ? (atendimento.data > hoje ? atendimento.data : hoje) : hoje;

  useEffect(() => {
    if (!atendimento) return;
    setItens(itensParaForm(atendimento.itens));
    // Agendado ainda não tem partes de verdade (a forma é provisória): começa com Pix no total.
    // Com sinal, ele já vem como a primeira parte, travada; a Ana só lança o resto.
    const gravadas = atendimento.atendimento_pagamentos.length > 0 ? atendimento.pagamentos : [];
    setPartes(partesIniciais(gravadas, Number(atendimento.valor_bruto), sinalAtivo(atendimento)));
    setVezes(1);
    setHoraRetorno(horaHM(atendimento.hora) || "09:00");
  }, [atendimento]);

  // Intervalo e liga/desliga vêm da ficha da cliente.
  useEffect(() => {
    if (!atendimento) return;
    setIntervalo(cliente?.retorno_dias ?? INTERVALO_PADRAO);
    setRetorno(!!cliente?.retorno_dias);
  }, [atendimento, cliente?.retorno_dias]);

  // Primeira data do retorno = data do atendimento (ou hoje) + intervalo; muda junto com o intervalo.
  useEffect(() => {
    setInicio(somarDias(base, intervalo));
    setPuladas(new Set());
  }, [base, intervalo]);

  const oferecerRetorno = !!atendimento && !carregandoFuturos && !jaTem;
  const agendarRetorno = oferecerRetorno && retorno;

  // Datas do retorno que caem num bloqueio ficam de fora (a primeira não pode cair).
  const datasRetorno = gerarDatas(inicio, intervalo, vezes);
  const duracaoRetorno = limitarDuracao(duracao).duracao;
  const { data: bloqRetorno = [] } = useBloqueiosNasDatas(datasRetorno, agendarRetorno);
  const bloqueadasRetorno = datasBloqueadas(datasRetorno, horaRetorno, duracaoRetorno, bloqRetorno);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!atendimento) return;
    const v = validarItens(itens);
    if ("erro" in v) return void toast.error(v.erro);
    const totalItens = somaItens(v.itens).valor;
    const sinal = sinalAtivo(atendimento);
    if (sinal && Math.round(sinal.valor * 100) > Math.round(totalItens * 100)) {
      return void toast.error(`O sinal (${brl(sinal.valor)}) passa do total (${brl(totalItens)}). Ajuste os serviços ou edite o sinal.`);
    }
    const pg = validarPagamentos(partes, totalItens);
    if ("erro" in pg) return void toast.error(pg.erro);
    if (agendarRetorno && !horaRetorno) return void toast.error("Informe a hora do retorno.");
    const primeiraBloqueada = agendarRetorno ? bloqueadasRetorno.get(datasRetorno[0] ?? "") : undefined;
    if (primeiraBloqueada) {
      return void toast.error(`O retorno cai num bloqueio: ${textoImpedimento(primeiraBloqueada)}. Troque a hora ou toque em outro dia no calendário.`);
    }
    setSaving(true);
    try {
      // O total vem da soma dos itens; o líquido, das taxas de cada parte (calculados no banco).
      const { atendimento: lido, duracaoAjustada } = await salvarAtendimentoComItens(
        atendimento.id,
        { status: "realizado", forma_pagamento: formaPrincipal(pg.pagamentos) },
        v.itens,
        pg.pagamentos,
      );
      toast.success(`Atendimento concluído · ${brl(lido.valor_bruto)}`);
      if (duracaoAjustada) toast.warning(`A duração total foi limitada a ${lido.duracao_min} min.`);
    } catch (err) {
      console.error(err);
      toast.error(mensagemErro(err, "Não foi possível concluir."));
      setSaving(false);
      qc.invalidateQueries({ queryKey: ["atendimentos"] });
      return;
    }

    if (agendarRetorno) {
      const datas = datasRetorno.filter((d) => !puladas.has(d) && !bloqueadasRetorno.has(d));
      try {
        const ids = await criarAgendamentosRecorrentes({
          clienteId: atendimento.cliente_id, datas, hora: horaRetorno, duracao, observacoes: "", itens: v.itens, intervaloDias: intervalo,
        });
        toast.success(
          ids.length === 1
            ? `Retorno agendado para ${datas[0]!.slice(8, 10)}/${datas[0]!.slice(5, 7)} às ${horaRetorno}`
            : `${plural(ids.length, "retorno agendado", "retornos agendados")} · ${intervalo === 1 ? "todo dia" : `a cada ${intervalo} dias`}`,
        );
        qc.invalidateQueries({ queryKey: ["clientes"] });
      } catch (err) {
        console.error(err);
        const motivo = mensagemErro(err, "");
        toast.error(`Atendimento concluído, mas o retorno não foi agendado${motivo ? `: ${motivo}.` : "."}`);
      }
    }
    setSaving(false);
    onClose();
    // Atualiza Histórico, ficha da cliente, Acerto e a própria agenda.
    qc.invalidateQueries({ queryKey: ["atendimentos"] });
  }

  return (
    <Drawer open={!!atendimento} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent className="max-h-[92vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="font-display text-2xl">Concluir atendimento</DrawerTitle>
          <DrawerDescription className="truncate">
            {atendimento?.clientes?.nome ?? "—"}
            {atendimento ? ` · ${dataBR(atendimento.data).slice(0, 5)}${atendimento.hora ? ` · ${horaHM(atendimento.hora)}` : ""}` : ""}
          </DrawerDescription>
        </DrawerHeader>
        <form onSubmit={salvar} className="space-y-5 overflow-y-auto px-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
          <ServicosPicker itens={itens} onChange={setItens} />
          <PagamentosPicker total={total} partes={partes} onChange={setPartes} taxas={taxas} dona={cfg?.nome_dona ?? "Simone"} />

          {jaTem ? (
            <p className="flex items-center gap-2 rounded-xl bg-secondary px-3 py-2.5 text-sm text-secondary-foreground">
              <CalendarDays className="size-4 shrink-0 text-primary" aria-hidden />
              Já tem próximo agendamento em {dataBR(jaTem.data).slice(0, 5)}{jaTem.hora ? ` às ${horaHM(jaTem.hora)}` : ""}.
            </p>
          ) : oferecerRetorno ? (
            <section className="space-y-4 rounded-2xl border bg-card p-3.5">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="agendar-retorno" className="flex items-center gap-2 font-semibold">
                  <CalendarPlus className="size-5 text-primary" aria-hidden /> Agendar retorno
                </label>
                <Switch id="agendar-retorno" checked={retorno} onCheckedChange={setRetorno} />
              </div>
              {retorno && (
                <>
                  <p className="-mt-2 text-xs text-muted-foreground">
                    {cliente?.retorno_dias ? "Intervalo da ficha da cliente." : "O intervalo fica salvo na ficha da cliente."} Mesmos serviços ({duracao} min).
                  </p>
                  <div className="space-y-2">
                    <Label htmlFor="hora-retorno">Hora do retorno</Label>
                    <Input id="hora-retorno" className="h-12 text-base" type="time" step={60} value={horaRetorno} onChange={(e) => setHoraRetorno(e.target.value)} />
                  </div>
                  <RecorrenciaPicker
                    inicio={inicio}
                    onInicio={setInicio}
                    hora={horaRetorno}
                    duracao={duracao}
                    intervalo={intervalo}
                    onIntervalo={setIntervalo}
                    vezes={vezes}
                    onVezes={setVezes}
                    puladas={puladas}
                    onPuladas={setPuladas}
                    hoje={hoje}
                    textoVezes="1 = só o próximo"
                    bloqueadas={bloqueadasRetorno}
                  />
                </>
              )}
            </section>
          ) : null}

          <Button type="submit" size="xl" disabled={saving}>
            {saving ? "Salvando..." : agendarRetorno ? "Concluir e agendar retorno" : "Concluir"}
          </Button>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
