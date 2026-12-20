import { FORMAS, brl, formaLabel, parseValor, type Forma } from "./format";
import { sinalRetido, type CamposSinal, type Sinal } from "./sinal";

/** Quem recebeu o dinheiro de uma parte: a Ana ou a dona do salão (no banco, sempre "simone"). */
export type Recebedor = "ana" | "simone";
export const RECEBEDORES: Recebedor[] = ["ana", "simone"];
const comoRecebedor = (r: unknown): Recebedor => (r === "simone" ? "simone" : "ana");

/** Uma parte do pagamento de um atendimento (tabela atendimento_pagamentos). */
export type Pagamento = { forma: Forma; valor: number; taxa_percentual: number; recebedor: Recebedor };

/**
 * Parte como digitada no formulário (valor em texto). `travada` = o sinal que a cliente já pagou:
 * entra no pagamento, mas não dá para mudar nem tirar no formulário.
 */
export type ParteForm = { key: string; forma: Forma; valor: string; recebedor: Recebedor; travada?: true };

/** Taxas atuais da maquininha, em %. */
export type Taxas = { debito: number; credito: number };

const r2 = (n: number) => Math.round(n * 100) / 100;
/** Comparação de dinheiro em centavos (evita 0,1 + 0,2 ≠ 0,3). */
const centavos = (n: number) => Math.round(n * 100);
export const MAX_PARTES = 4;

export const taxaDaForma = (forma: Forma, taxas: Taxas) =>
  forma === "debito" ? taxas.debito : forma === "credito" ? taxas.credito : 0;

/** Valor para o campo do formulário: 150 → "150,00". */
export const valorParaCampo = (n: number) => n.toFixed(2).replace(".", ",");

let seq = 0;
export const novaChaveParte = () => `parte-${++seq}`;

/**
 * Partes do atendimento em ordem. Concluídos sem partes (versões antigas) viram uma parte só
 * com forma_pagamento e valor_bruto. Total 0 (serviço grátis) não tem parte. Falta ou
 * cancelamento: só o sinal que ficou (se ficou), que é o que entrou de dinheiro.
 */
export function pagamentosDoAtendimento(a: {
  atendimento_pagamentos?:
    | { forma: string; valor: number | string; taxa_percentual: number | string; ordem: number; recebedor?: string | null }[]
    | null;
  forma_pagamento: string;
  valor_bruto: number | string;
  taxa_percentual: number | string;
  status?: string;
} & CamposSinal): Pagamento[] {
  if (a.status === "faltou" || a.status === "cancelado") {
    const s = sinalRetido({ ...a, status: a.status });
    return s ? [{ forma: s.forma, valor: s.valor, taxa_percentual: 0, recebedor: s.recebedor }] : [];
  }
  const lista = a.atendimento_pagamentos ?? [];
  if (lista.length > 0) {
    return [...lista]
      .sort((x, y) => x.ordem - y.ordem)
      .map((p) => ({
        forma: p.forma as Forma,
        valor: Number(p.valor),
        taxa_percentual: Number(p.taxa_percentual),
        recebedor: comoRecebedor(p.recebedor),
      }));
  }
  const bruto = Number(a.valor_bruto);
  return bruto > 0
    ? [{ forma: a.forma_pagamento as Forma, valor: bruto, taxa_percentual: Number(a.taxa_percentual), recebedor: "ana" }]
    : [];
}

/** "Pix + Crédito" (sem repetir forma); sem partes = "Sem cobrança". */
export const formasLabel = (pagamentos: { forma: string }[]) =>
  pagamentos.length === 0 ? "Sem cobrança" : [...new Set(pagamentos.map((p) => formaLabel(p.forma)))].join(" + ");

/** "Pix R$ 70,00 + Crédito R$ 80,00"; com `dona`, marca as partes que ela recebeu: "Pix R$ 70,00 (Simone)". */
export const partesTexto = (pagamentos: { forma: string; valor: number; recebedor?: Recebedor }[], dona?: string) =>
  pagamentos
    .map((p) => `${formaLabel(p.forma)} ${brl(p.valor)}${dona && p.recebedor === "simone" ? ` (${dona})` : ""}`)
    .join(" + ");

/**
 * Quem recebeu, para listas: "" quando foi tudo com a Ana (o normal), "Recebido pela Simone"
 * quando foi tudo com a dona, "Ana + Simone receberam" quando dividiu.
 */
export function recebedoresLabel(pagamentos: { recebedor: Recebedor }[], dona: string): string {
  const quem = new Set(pagamentos.map((p) => p.recebedor));
  if (!quem.has("simone")) return "";
  return quem.has("ana") ? `Ana + ${dona} receberam` : `Recebido pela ${dona}`;
}

/** Forma de maior valor (a primeira em caso de empate); gravada em atendimentos.forma_pagamento. */
export function formaPrincipal(pagamentos: { forma: Forma; valor: number }[]): Forma {
  let melhor = pagamentos[0];
  for (const p of pagamentos) if (melhor && p.valor > melhor.valor) melhor = p;
  return melhor?.forma ?? "pix";
}

/**
 * Partes iniciais do formulário: as gravadas ou, sem nenhuma, Pix com o total. Com sinal (ao
 * concluir), o sinal vem primeiro e travado, e a parte em Pix fica só com o que falta. Se já há
 * partes gravadas (voltou para agendado e vai concluir de novo), a parte igual ao sinal volta
 * travada e em primeiro.
 */
export function partesIniciais(
  pagamentos: { forma: Forma; valor: number; recebedor?: Recebedor }[],
  total: number,
  sinal?: Sinal | null,
): ParteForm[] {
  if (pagamentos.length > 0) {
    const partes: ParteForm[] = pagamentos.map((p) => ({
      key: novaChaveParte(),
      forma: p.forma,
      valor: valorParaCampo(p.valor),
      recebedor: comoRecebedor(p.recebedor),
    }));
    const i = sinal
      ? pagamentos.findIndex(
          (p) => p.forma === sinal.forma && centavos(p.valor) === centavos(sinal.valor) && comoRecebedor(p.recebedor) === sinal.recebedor,
        )
      : -1;
    if (i < 0) return partes;
    return [{ ...partes[i]!, travada: true }, ...partes.filter((_, j) => j !== i)];
  }
  if (sinal) {
    const travada: ParteForm = {
      key: novaChaveParte(), forma: sinal.forma, valor: valorParaCampo(sinal.valor), recebedor: sinal.recebedor, travada: true,
    };
    const resto = r2(total - sinal.valor);
    return resto > 0 ? [travada, { key: novaChaveParte(), forma: "pix", valor: valorParaCampo(resto), recebedor: "ana" }] : [travada];
  }
  return [{ key: novaChaveParte(), forma: "pix", valor: valorParaCampo(total), recebedor: "ana" }];
}

/**
 * O total mudou (serviço trocado): com uma parte livre só, ela acompanha o total (menos o sinal
 * travado). Sobrou nada além do sinal: a parte livre sai; faltou e não há parte livre: entra uma
 * em Pix. Com duas ou mais partes livres, não mexe (devolve null).
 */
export function acompanharTotal(partes: ParteForm[], total: number): ParteForm[] | null {
  const travadas = partes.filter((p) => p.travada);
  const livres = partes.filter((p) => !p.travada);
  if (livres.length > 1) return null;
  const pago = travadas.reduce((s, p) => {
    const v = parseValor(p.valor);
    return s + (Number.isFinite(v) ? v : 0);
  }, 0);
  const resto = r2(total - pago);
  if (travadas.length === 0) return livres[0] ? [{ ...livres[0], valor: valorParaCampo(total) }] : null;
  if (resto <= 0) return livres.length === 0 ? null : travadas;
  return [...travadas, livres[0] ? { ...livres[0], valor: valorParaCampo(resto) } : { key: novaChaveParte(), forma: "pix", valor: valorParaCampo(resto), recebedor: "ana" }];
}

export type ResumoPagamentos = {
  soma: number;
  /** total − soma (positivo = falta; negativo = passou). */
  diferenca: number;
  fechou: boolean;
  /** Alguma parte com valor vazio, zero ou inválido. */
  invalida: boolean;
  /** Prévia das taxas com as taxas atuais e do líquido (válidos quando fechou). */
  taxas: number;
  liquido: number;
  /** Quanto cada uma recebeu (valor digitado, antes das taxas). */
  porRecebedor: Record<Recebedor, number>;
};

export function resumoPagamentos(partes: ParteForm[], total: number, taxas: Taxas): ResumoPagamentos {
  let soma = 0;
  let somaTaxas = 0;
  let invalida = false;
  const porRecebedor: Record<Recebedor, number> = { ana: 0, simone: 0 };
  for (const p of partes) {
    const v = parseValor(p.valor);
    if (!Number.isFinite(v) || v <= 0) {
      invalida = true;
      continue;
    }
    soma += v;
    somaTaxas += (v * taxaDaForma(p.forma, taxas)) / 100;
    porRecebedor[p.recebedor] += v;
  }
  const diferenca = r2(total - soma);
  return {
    soma: r2(soma),
    diferenca,
    fechou: !invalida && centavos(soma) === centavos(total),
    invalida,
    taxas: r2(somaTaxas),
    liquido: r2(total - somaTaxas),
    porRecebedor: { ana: r2(porRecebedor.ana), simone: r2(porRecebedor.simone) },
  };
}

/**
 * Valida as partes contra o total. Total 0 dispensa pagamento. Devolve as partes para o banco
 * (a taxa de cada parte é gravada pelo banco) ou a mensagem de erro.
 */
export function validarPagamentos(
  partes: ParteForm[],
  total: number,
): { pagamentos: { forma: Forma; valor: number; recebedor: Recebedor }[] } | { erro: string } {
  if (centavos(total) === 0) return { pagamentos: [] };
  if (partes.length === 0) return { erro: "Informe a forma de pagamento." };
  const out: { forma: Forma; valor: number; recebedor: Recebedor }[] = [];
  for (const p of partes) {
    const v = parseValor(p.valor);
    if (!Number.isFinite(v) || v <= 0) return { erro: `Valor inválido no ${formaLabel(p.forma)}.` };
    out.push({ forma: p.forma, valor: r2(v), recebedor: p.recebedor });
  }
  const diff = centavos(total) - centavos(out.reduce((s, p) => s + p.valor, 0));
  if (diff > 0) return { erro: `Faltam ${brl(diff / 100)} para fechar o total.` };
  if (diff < 0) return { erro: `Os pagamentos passaram ${brl(-diff / 100)} do total.` };
  return { pagamentos: out };
}

/**
 * "Dividir": acrescenta uma parte com o que falta. Se nada falta, divide a última ao meio.
 * A forma da parte nova é a primeira ainda não usada; quem recebeu começa como "ana".
 */
export function dividirPagamento(partes: ParteForm[], total: number): ParteForm[] {
  if (partes.length >= MAX_PARTES) return partes;
  const usadas = new Set(partes.map((p) => p.forma));
  const forma = FORMAS.find((f) => !usadas.has(f.value))?.value ?? "pix";
  const soma = partes.reduce((s, p) => {
    const v = parseValor(p.valor);
    return s + (Number.isFinite(v) ? v : 0);
  }, 0);
  const falta = r2(total - soma);
  if (falta > 0) return [...partes, { key: novaChaveParte(), forma, valor: valorParaCampo(falta), recebedor: "ana" }];

  const ultima = partes[partes.length - 1];
  const vUltima = ultima ? parseValor(ultima.valor) : Number.NaN;
  // O sinal travado não se divide: entra uma parte nova vazia.
  if (!ultima || ultima.travada || !Number.isFinite(vUltima) || vUltima <= 0.01) {
    return [...partes, { key: novaChaveParte(), forma, valor: "", recebedor: "ana" }];
  }
  const metade = Math.floor((vUltima * 100) / 2) / 100;
  return [
    ...partes.slice(0, -1),
    { ...ultima, valor: valorParaCampo(r2(vUltima - metade)) },
    { key: novaChaveParte(), forma, valor: valorParaCampo(metade), recebedor: "ana" },
  ];
}

export type TotalForma = { forma: Forma; valor: number; taxa: number };

/** Quanto entrou em cada forma (e a taxa descontada), na ordem Pix, Dinheiro, Débito, Crédito. */
export function totaisPorForma(atendimentos: { pagamentos: Pagamento[] }[]): TotalForma[] {
  const m = new Map<Forma, { valor: number; taxa: number }>();
  for (const a of atendimentos) {
    for (const p of a.pagamentos) {
      const t = m.get(p.forma) ?? { valor: 0, taxa: 0 };
      m.set(p.forma, { valor: t.valor + p.valor, taxa: t.taxa + (p.valor * p.taxa_percentual) / 100 });
    }
  }
  return FORMAS.filter((f) => m.has(f.value)).map((f) => {
    const t = m.get(f.value)!;
    return { forma: f.value, valor: r2(t.valor), taxa: r2(t.taxa) };
  });
}
