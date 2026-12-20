/**
 * Visualização em grade do dia: posição dos atendimentos e bloqueios numa linha do tempo e os
 * vãos livres do expediente. Tudo em minutos desde 00:00.
 */

/** Altura de 1 minuto na grade (1h = 96px). */
export const PX_POR_MIN = 1.6;

export type Faixa = { inicio: number; fim: number };

/** Faixa da grade: o expediente, esticado para caber o que estiver fora dele, em passos de 30 min. */
export function faixaDaGrade(expediente: Faixa, itens: Faixa[]): Faixa {
  const inicio = Math.min(expediente.inicio, ...itens.map((i) => i.inicio));
  const fim = Math.max(expediente.fim, ...itens.map((i) => i.fim));
  return { inicio: Math.max(0, Math.floor(inicio / 30) * 30), fim: Math.min(24 * 60, Math.ceil(fim / 30) * 30) };
}

/**
 * Encaixes (horários que se sobrepõem) dividem a largura: cada item ganha uma coluna e o total de
 * colunas do seu grupo. Sobreposição curta (até `tolerancia` min, ex.: a próxima cliente chega
 * 10 min antes de a anterior terminar) não divide: o de depois fica por cima, com a largura inteira.
 */
export function emColunas<T extends Faixa>(itens: readonly T[], tolerancia = 15): (T & { coluna: number; colunas: number })[] {
  const ord = [...itens].sort((a, b) => a.inicio - b.inicio || b.fim - a.fim);
  const conflita = (x: Faixa, y: Faixa) => Math.min(x.fim, y.fim) - Math.max(x.inicio, y.inicio) > tolerancia;
  // Grupos = quem se sobrepõe de verdade, direta ou indiretamente.
  const pai = ord.map((_, i) => i);
  const raiz = (i: number): number => (pai[i] === i ? i : (pai[i] = raiz(pai[i]!)));
  const coluna: number[] = [];
  ord.forEach((it, i) => {
    const usadas = new Set<number>();
    for (let j = 0; j < i; j++) {
      if (!conflita(it, ord[j]!)) continue;
      usadas.add(coluna[j]!);
      pai[raiz(i)] = raiz(j);
    }
    let c = 0;
    while (usadas.has(c)) c++;
    coluna.push(c);
  });
  const total = new Map<number, number>();
  ord.forEach((_, i) => total.set(raiz(i), Math.max(total.get(raiz(i)) ?? 0, coluna[i]! + 1)));
  return ord.map((it, i) => ({ ...it, coluna: coluna[i]!, colunas: total.get(raiz(i))! }));
}

/**
 * Vãos livres dentro do expediente, a partir de `desde` (hoje: agora; dia que passou: nenhum),
 * tirando o que está ocupado. Vão menor que `minimo` minutos não conta.
 */
export function vaosLivres(expediente: Faixa, ocupados: readonly Faixa[], desde: number, minimo = 15): Faixa[] {
  const vaos: Faixa[] = [];
  let cursor = Math.max(expediente.inicio, desde);
  for (const o of [...ocupados].sort((a, b) => a.inicio - b.inicio)) {
    if (cursor >= expediente.fim) break;
    if (o.fim <= cursor) continue;
    if (o.inicio > cursor) vaos.push({ inicio: cursor, fim: Math.min(o.inicio, expediente.fim) });
    cursor = Math.max(cursor, o.fim);
  }
  if (cursor < expediente.fim) vaos.push({ inicio: cursor, fim: expediente.fim });
  return vaos.filter((v) => v.fim - v.inicio >= minimo);
}

/** "20 min", "1h", "1h20". */
export function duracaoCurta(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

/** Horário para agendar ao tocar num vão: a meia hora cheia onde tocou, nunca antes do começo do vão. */
export function horaDoToque(vao: Faixa, minutoTocado: number, passo = 30): number {
  const cheio = Math.floor(minutoTocado / passo) * passo;
  return Math.min(Math.max(vao.inicio, cheio), vao.fim - 1);
}

/** De onde contam os vãos: dia futuro, desde o começo; hoje, desde agora (arredondado a 5 min); dia que passou, nunca. */
export function vaosDesde(dia: string, hoje: string, agoraMin: number): number {
  if (dia > hoje) return 0;
  if (dia < hoje) return Number.POSITIVE_INFINITY;
  return Math.ceil(agoraMin / 5) * 5;
}
