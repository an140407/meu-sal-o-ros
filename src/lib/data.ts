import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { itensDoAtendimento, limitarDuracao, somaItens, type ItemServico } from "./itens";
import { pagamentosDoAtendimento, type Pagamento } from "./pagamentos";
import { sinalRetido } from "./sinal";
import type { Membro, Ocupado } from "./recorrencia";
import type { RepasseDiario } from "./acerto";
import { novaSerieId, type Bloqueio } from "./bloqueios";
import type { Forma } from "./format";

export type Status = "agendado" | "realizado" | "cancelado" | "faltou";
export const STATUS_ATIVOS: Status[] = ["agendado", "realizado"];

export type Cliente = Tables<"clientes">;
export type Servico = Tables<"servicos"> & { duracao_min: number };
export type Config = Tables<"configuracoes"> & { hora_inicio: string | null; hora_fim: string | null };
type ItemRow = ItemServico & { ordem: number };
type PagamentoRow = { forma: string; valor: number; taxa_percentual: number; ordem: number; recebedor: string };
export type Atendimento = Tables<"atendimentos"> & {
  status: Status;
  duracao_min: number;
  clientes: { nome: string } | null;
  servicos: { nome: string } | null;
  atendimento_servicos: ItemRow[];
  atendimento_pagamentos: PagamentoRow[];
  /** Itens em ordem (atendimento antigo sem itens = 1 item com servicos(nome) e valor_bruto). */
  itens: ItemServico[];
  /** Partes do pagamento em ordem (concluído antigo sem partes = 1 parte com forma_pagamento e valor_bruto). */
  pagamentos: Pagamento[];
};

/** Colunas lidas em toda consulta de atendimentos (inclui serviços e partes do pagamento). */
const SELECT_ATENDIMENTO =
  "*, clientes(nome), servicos(nome), atendimento_servicos(nome, valor, duracao_min, servico_id, ordem), atendimento_pagamentos(forma, valor, taxa_percentual, ordem, recebedor)";
const ORDEM_ITENS = { referencedTable: "atendimento_servicos" } as const;

const comItens = (rows: unknown): Atendimento[] =>
  (rows as Omit<Atendimento, "itens" | "pagamentos">[]).map((a) => ({
    ...a,
    itens: itensDoAtendimento(a),
    pagamentos: pagamentosDoAtendimento(a),
  }));

let setupFeito = false;
async function garantirSetup() {
  if (setupFeito) return;
  await supabase.rpc("garantir_setup");
  setupFeito = true;
}

export const useClientes = () =>
  useQuery({
    queryKey: ["clientes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("clientes").select("*");
      if (error) throw error;
      // Ordena no cliente: ignora acentos e maiúsculas ("Ágata" junto de "Ana").
      return data.sort((a: Cliente, b: Cliente) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
    },
  });

export const useServicos = () =>
  useQuery({
    queryKey: ["servicos"],
    queryFn: async () => {
      await garantirSetup();
      const { data, error } = await supabase.from("servicos").select("*").order("nome");
      if (error) throw error;
      return data as Servico[];
    },
  });

export const useConfig = () =>
  useQuery({
    queryKey: ["config"],
    queryFn: async () => {
      await garantirSetup();
      const { data, error } = await supabase.from("configuracoes").select("*").maybeSingle();
      if (error) throw error;
      return data as Config | null;
    },
  });

export const useAtendimentos = (clienteId?: string) =>
  useQuery({
    queryKey: ["atendimentos", clienteId ?? "todos"],
    queryFn: async () => {
      let q = supabase
        .from("atendimentos")
        .select(SELECT_ATENDIMENTO)
        .order("ordem", ORDEM_ITENS)
        .eq("status", "realizado")
        .order("data", { ascending: false })
        .order("hora", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });
      if (clienteId) q = q.eq("cliente_id", clienteId);
      const { data, error } = await q;
      if (error) throw error;
      return comItens(data);
    },
  });

/** Todos os status, de `inicio` a `fim` (inclusive). Prefixo "atendimentos" para ser invalidada junto. */
export const useAgenda = (inicio: string, fim: string) =>
  useQuery({
    queryKey: ["atendimentos", "agenda", inicio, fim],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atendimentos")
        .select(SELECT_ATENDIMENTO)
        .order("ordem", ORDEM_ITENS)
        .gte("data", inicio)
        .lte("data", fim)
        .order("data")
        .order("hora", { nullsFirst: false })
        .order("created_at");
      if (error) throw error;
      return comItens(data);
    },
  });

export const proximoMes = (mes: string) => {
  const [y, m] = mes.split("-").map(Number) as [number, number];
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
};

/** Status que podem ter dinheiro no acerto: concluído, ou falta/cancelamento com sinal retido. */
const STATUS_COM_DINHEIRO: Status[] = ["realizado", "faltou", "cancelado"];
const comDinheiro = <T extends Atendimento>(lista: T[]) => lista.filter((a) => a.status === "realizado" || sinalRetido(a));

/** Concluídos do mês e faltas/cancelamentos com sinal retido (o Acerto). */
export const useAtendimentosMes = (mes: string) =>
  useQuery({
    queryKey: ["atendimentos", "mes", mes],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atendimentos")
        .select(SELECT_ATENDIMENTO)
        .order("ordem", ORDEM_ITENS)
        .in("status", STATUS_COM_DINHEIRO)
        .gte("data", `${mes}-01`)
        .lt("data", proximoMes(mes))
        .order("data")
        .order("hora", { nullsFirst: false })
        .order("created_at");
      if (error) throw error;
      return comDinheiro(comItens(data));
    },
  });

/** Agendamentos 'agendado' da cliente de `hoje` em diante, em ordem cronológica. */
export const useProximosDaCliente = (clienteId: string, hoje: string) =>
  useQuery({
    queryKey: ["atendimentos", "proximos", clienteId, hoje],
    enabled: !!clienteId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atendimentos")
        .select(SELECT_ATENDIMENTO)
        .order("ordem", ORDEM_ITENS)
        .eq("cliente_id", clienteId)
        .eq("status", "agendado")
        .gte("data", hoje)
        .order("data")
        .order("hora", { nullsFirst: false });
      if (error) throw error;
      return comItens(data);
    },
  });

/** Ids das clientes com algum 'agendado' a partir de `hoje`. */
export const useClientesComAgendamento = (hoje: string) =>
  useQuery({
    queryKey: ["atendimentos", "agendados-futuros", hoje],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atendimentos")
        .select("cliente_id")
        .eq("status", "agendado")
        .gte("data", hoje);
      if (error) throw error;
      return new Set<string>(data.map((a) => a.cliente_id));
    },
  });

/** Todos os status, de `inicio` (inclusive) até `fim` (exclusive), para as estatísticas. */
export const useAtendimentosPeriodo = (inicio: string, fim: string) =>
  useQuery({
    queryKey: ["atendimentos", "periodo", inicio, fim],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atendimentos")
        .select(SELECT_ATENDIMENTO)
        .order("ordem", ORDEM_ITENS)
        .gte("data", inicio)
        .lt("data", fim);
      if (error) throw error;
      return comItens(data);
    },
  });

export type Despesa = Tables<"despesas">;

/** Só data, status, valor e sinal dos atendimentos do mês: para comparar com o mês anterior. */
export const useValoresDoMes = (mes: string, ativo = true) =>
  useQuery({
    queryKey: ["atendimentos", "valores", mes],
    enabled: ativo,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atendimentos")
        // "*" (e não as colunas do sinal pelo nome): antes do SQL do sinal a consulta continua funcionando.
        .select("*")
        .gte("data", `${mes}-01`)
        .lt("data", proximoMes(mes));
      if (error) throw error;
      return data;
    },
  });

export const useDespesas = (mes: string, ativo = true) =>
  useQuery({
    queryKey: ["despesas", mes],
    enabled: ativo,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("despesas")
        .select("*")
        .gte("data", `${mes}-01`)
        .lt("data", proximoMes(mes))
        .order("data", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

/** Concluídos (e sinais retidos em faltas/cancelamentos) de `desde` em diante: acerto diário entre a Ana e a dona. */
export const useRealizadosDesde = (desde: string) =>
  useQuery({
    queryKey: ["atendimentos", "realizados-desde", desde],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atendimentos")
        .select(SELECT_ATENDIMENTO)
        .order("ordem", ORDEM_ITENS)
        .in("status", STATUS_COM_DINHEIRO)
        .gte("data", desde)
        .order("data")
        .order("hora", { nullsFirst: false });
      if (error) throw error;
      return comDinheiro(comItens(data));
    },
  });

/** Repasses diários de `desde` em diante (os dois sentidos). */
export const useRepassesDiarios = (desde: string) =>
  useQuery({
    queryKey: ["repasses-diarios", desde],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("repasses_diarios")
        .select("id, dia, de, valor, created_at")
        .gte("dia", desde)
        .order("dia")
        .order("created_at");
      if (error) throw error;
      return data as RepasseDiario[];
    },
  });

/** Grava repasses confirmados (um por dia) e devolve os ids, para o "Desfazer". */
export async function registrarRepasses(repasses: { dia: string; de: "ana" | "simone"; valor: number }[]): Promise<string[]> {
  if (repasses.length === 0) return [];
  const { data, error } = await supabase.from("repasses_diarios").insert(repasses).select("id");
  if (error) throw error;
  return (data ?? []).map((r) => r.id);
}

export async function excluirRepasses(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await supabase.from("repasses_diarios").delete().in("id", ids);
  if (error) throw error;
}

/**
 * Grava o atendimento, seus serviços e (se vierem) as partes do pagamento. Nunca grava
 * valor_bruto nem valor_liquido: o banco soma os itens e desconta a taxa de cada parte.
 * servico_id = serviço do 1º item (compatibilidade); duracao_min = soma, limitada a 15–480.
 * Ordem: atendimento → troca itens (e partes) numa transação → relê.
 */
export async function salvarAtendimentoComItens(
  id: string | null,
  campos: Omit<TablesUpdate<"atendimentos">, "valor_bruto" | "valor_liquido" | "servico_id" | "duracao_min">,
  itens: ItemServico[],
  pagamentos?: { forma: Forma; valor: number; recebedor: "ana" | "simone" }[],
): Promise<{ atendimento: Atendimento; duracaoAjustada: boolean }> {
  if (itens.length === 0) throw new Error("Atendimento sem serviços.");
  const { duracao, ajustada } = limitarDuracao(somaItens(itens).duracao);
  const linha = { ...campos, servico_id: itens[0]!.servico_id, duracao_min: duracao };

  let atendimentoId = id;
  if (id) {
    const { error } = await supabase.from("atendimentos").update(linha).eq("id", id);
    if (error) throw error;
  } else {
    const { data: criado, error } = await supabase
      .from("atendimentos")
      .insert(linha as TablesInsert<"atendimentos">)
      .select("id")
      .single();
    if (error) throw error;
    atendimentoId = criado.id;
  }

  // Troca itens (e partes do pagamento) numa única transação; a ordem é a posição na lista.
  const pItens = itens.map((i) => ({ servico_id: i.servico_id, nome: i.nome, valor: i.valor, duracao_min: i.duracao_min }));
  const { error: eItens } = pagamentos
    ? await supabase.rpc("salvar_itens_e_pagamentos", {
        p_atendimento_id: atendimentoId!,
        p_itens: pItens,
        p_pagamentos: pagamentos.map((p) => ({ forma: p.forma, valor: p.valor, recebedor: p.recebedor })),
      })
    : await supabase.rpc("substituir_itens_atendimento", { p_atendimento_id: atendimentoId!, p_itens: pItens });
  if (eItens) {
    // Atendimento novo sem itens ficaria órfão (valor 0): desfaz o que acabou de ser criado.
    if (!id) await supabase.from("atendimentos").delete().eq("id", atendimentoId!);
    throw eItens;
  }

  const { data: lido, error: eLer } = await supabase
    .from("atendimentos")
    .select(SELECT_ATENDIMENTO)
    .order("ordem", ORDEM_ITENS)
    .eq("id", atendimentoId!)
    .single();
  if (eLer) throw eLer;
  return { atendimento: comItens([lido])[0]!, duracaoAjustada: ajustada };
}

/** Agendamentos ativos (agendado/realizado) nas datas informadas, para avisar conflitos de uma série. */
export const useOcupadosNasDatas = (datas: string[], ativo = true) =>
  useQuery({
    queryKey: ["atendimentos", "ocupados", datas.join(",")],
    enabled: ativo && datas.length > 0,
    queryFn: async (): Promise<Ocupado[]> => {
      const { data, error } = await supabase
        .from("atendimentos")
        .select("id, data, hora, duracao_min, status, clientes(nome)")
        .in("data", datas)
        .in("status", STATUS_ATIVOS);
      if (error) throw error;
      return (data as unknown as (Omit<Ocupado, "cliente"> & { clientes: { nome: string } | null })[]).map((o) => ({
        id: o.id, data: o.data, hora: o.hora, duracao_min: o.duracao_min, status: o.status, cliente: o.clientes?.nome ?? "outra cliente",
      }));
    },
  });

/** Todos os agendamentos das séries informadas (id, data, hora, duração, status), agrupados por serie_id. */
export const useMembrosSeries = (serieIds: string[]) => {
  const ids = [...new Set(serieIds)].sort();
  return useQuery({
    queryKey: ["atendimentos", "series", ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("atendimentos")
        .select("*") // inclui o sinal quando o SQL já foi aplicado, sem quebrar antes dele
        .in("serie_id", ids);
      if (error) throw error;
      const m = new Map<string, Membro[]>();
      for (const a of data as Membro[]) m.set(a.serie_id!, [...(m.get(a.serie_id!) ?? []), a]);
      return m;
    },
  });
};

/**
 * Cria de 1 a 60 agendamentos de uma vez (mesma cliente, hora, duração e serviços), numa
 * transação no banco. Com mais de uma data, todos ficam na mesma série. Guarda o intervalo
 * na ficha da cliente.
 */
export async function criarAgendamentosRecorrentes(p: {
  clienteId: string;
  datas: string[];
  hora: string;
  duracao: number;
  observacoes: string;
  itens: ItemServico[];
  intervaloDias: number;
}): Promise<string[]> {
  const { data, error } = await supabase.rpc("criar_agendamentos_recorrentes", {
    p_cliente_id: p.clienteId,
    p_datas: p.datas,
    p_hora: p.hora,
    p_duracao_min: limitarDuracao(p.duracao).duracao,
    p_observacoes: p.observacoes,
    p_itens: p.itens.map((i) => ({ servico_id: i.servico_id, nome: i.nome, valor: i.valor, duracao_min: i.duracao_min })),
    p_intervalo_dias: p.intervaloDias,
  });
  if (error) throw error;
  return data ?? [];
}

/**
 * "Este e os próximos": depois de salvar este agendamento (já com data/hora nova), leva para os
 * próximos escolhidos o mesmo deslocamento de dias, o horário, os serviços, a duração, as
 * observações e a cliente deste — tudo numa transação. Devolve quantos mudaram.
 */
export async function remarcarProximosDaSerie(p: { atendimentoId: string; dataAntes: string; ids: string[]; hoje: string }): Promise<number> {
  if (p.ids.length === 0) return 0;
  const { data, error } = await supabase.rpc("remarcar_proximos_da_serie", {
    p_atendimento_id: p.atendimentoId,
    p_data_antes: p.dataAntes,
    p_ids: p.ids,
    p_hoje: p.hoje,
  });
  if (error) throw error;
  return data ?? 0;
}

/** Apaga a ficha e tudo o que é da cliente (agendamentos, atendimentos, serviços e pagamentos). */
export async function excluirCliente(clienteId: string): Promise<number> {
  const { data, error } = await supabase.rpc("excluir_cliente", { p_cliente_id: clienteId });
  if (error) throw error;
  return data ?? 0;
}

/**
 * Grava o intervalo de retorno (1–365) e, com `reorganizar`, redistribui os próximos
 * agendamentos das séries da cliente (ver `planoReorganizacao`). Retorna quantos mudaram de data.
 */
export async function alterarRetornoCliente(p: { clienteId: string; dias: number; reorganizar: boolean; hoje: string }): Promise<number> {
  const { data, error } = await supabase.rpc("alterar_retorno_cliente", {
    p_cliente_id: p.clienteId,
    p_dias: p.dias,
    p_reorganizar: p.reorganizar,
    p_hoje: p.hoje,
  });
  if (error) throw error;
  return data ?? 0;
}

// ——— Bloqueios de horário ———

const SELECT_BLOQUEIO = "id, data, hora_inicio, hora_fim, descricao, serie_id";
/** Sem a tabela (SQL ainda não aplicado) não insiste: a agenda segue sem bloqueios. */
const semTabela = (err: unknown) => ["PGRST205", "42P01"].includes((err as { code?: string } | null)?.code ?? "");
const tentarDeNovo = (falhas: number, err: unknown) => !semTabela(err) && falhas < 3;

/** Bloqueios de `inicio` a `fim` (inclusive), por data e hora (dia inteiro primeiro). */
export const useBloqueios = (inicio: string, fim: string) =>
  useQuery({
    queryKey: ["bloqueios", "periodo", inicio, fim],
    retry: tentarDeNovo,
    enabled: !!inicio && !!fim,
    queryFn: async (): Promise<Bloqueio[]> => {
      const { data, error } = await supabase
        .from("bloqueios")
        .select(SELECT_BLOQUEIO)
        .gte("data", inicio)
        .lte("data", fim)
        .order("data")
        .order("hora_inicio", { nullsFirst: true })
        .order("hora_fim", { nullsFirst: true });
      if (error) throw error;
      return data;
    },
  });

/** Bloqueios nas datas informadas (séries, retorno, remarcar e reorganizar). */
export const useBloqueiosNasDatas = (datas: string[], ativo = true) => {
  const unicas = [...new Set(datas.filter(Boolean))].sort();
  return useQuery({
    queryKey: ["bloqueios", "datas", unicas.join(",")],
    retry: tentarDeNovo,
    enabled: ativo && unicas.length > 0,
    queryFn: async (): Promise<Bloqueio[]> => {
      const { data, error } = await supabase.from("bloqueios").select(SELECT_BLOQUEIO).in("data", unicas);
      if (error) throw error;
      return data;
    },
  });
};

/** Todos os bloqueios de uma série, por data. */
export const useSerieDeBloqueios = (serieId: string | null | undefined) =>
  useQuery({
    queryKey: ["bloqueios", "serie", serieId ?? ""],
    retry: tentarDeNovo,
    enabled: !!serieId,
    queryFn: async (): Promise<Bloqueio[]> => {
      const { data, error } = await supabase.from("bloqueios").select(SELECT_BLOQUEIO).eq("serie_id", serieId!).order("data");
      if (error) throw error;
      return data;
    },
  });

type CamposBloqueio = { hora_inicio: string | null; hora_fim: string | null; descricao: string | null };
/** Um bloqueio ou "este e os próximos" de uma série (a partir da data dele). */
export type AlvoBloqueio = { id: string } | { serieId: string; aPartirDe: string };

/** Cria um bloqueio por data, numa gravação só; com mais de uma data, todos ficam na mesma série. */
export async function criarBloqueios(p: { datas: string[] } & CamposBloqueio): Promise<number> {
  const datas = [...new Set(p.datas)].sort();
  if (datas.length === 0) return 0;
  const serie_id = datas.length > 1 ? novaSerieId() : null;
  const linhas = datas.map((data) => ({ data, hora_inicio: p.hora_inicio, hora_fim: p.hora_fim, descricao: p.descricao, serie_id }));
  const { error } = await supabase.from("bloqueios").insert(linhas);
  if (error) throw error;
  return linhas.length;
}

/** Muda horas e descrição (e, num bloqueio só, a data). Devolve quantos mudaram. */
export async function atualizarBloqueios(alvo: AlvoBloqueio, campos: CamposBloqueio & { data?: string }): Promise<number> {
  const q = supabase.from("bloqueios").update(campos);
  const { data, error } = await ("id" in alvo ? q.eq("id", alvo.id) : q.eq("serie_id", alvo.serieId).gte("data", alvo.aPartirDe)).select("id");
  if (error) throw error;
  return (data ?? []).length;
}

/** Exclui um bloqueio ou "este e os próximos" da série. Devolve quantos saíram. */
export async function excluirBloqueios(alvo: AlvoBloqueio): Promise<number> {
  const q = supabase.from("bloqueios").delete();
  const { data, error } = await ("id" in alvo ? q.eq("id", alvo.id) : q.eq("serie_id", alvo.serieId).gte("data", alvo.aPartirDe)).select("id");
  if (error) throw error;
  return (data ?? []).length;
}

/** Desfazer a exclusão: grava de novo os mesmos bloqueios (mesmo id e série). */
export async function restaurarBloqueios(bloqueios: Bloqueio[]): Promise<void> {
  if (bloqueios.length === 0) return;
  const linhas = bloqueios.map(({ id, data, hora_inicio, hora_fim, descricao, serie_id }) => ({ id, data, hora_inicio, hora_fim, descricao, serie_id }));
  const { error } = await supabase.from("bloqueios").insert(linhas);
  if (error) throw error;
}
