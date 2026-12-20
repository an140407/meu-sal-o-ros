import { diaSemana, hojeISO, horaDeMinutos, horaHM, minutos, nomeDoMes, somarDias } from "./format";

/**
 * Telefone no formato do wa.me (só dígitos, com DDI 55) ou null se inválido.
 * 10/11 dígitos = DDD + número; 12/13 começando com 55 = já tem DDI.
 */
export function normalizarTelefone(telefone: string | null | undefined): string | null {
  const d = (telefone ?? "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) return `55${d}`;
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) return d;
  return null;
}

/** Telefone para leitura: "(11) 98765-4321" / "(11) 3456-7890". Fora do padrão, devolve como foi digitado. */
export function formatarTelefone(telefone: string | null | undefined): string {
  const bruto = (telefone ?? "").trim();
  let d = bruto.replace(/\D/g, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return bruto;
}

export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? "";

/** Link do WhatsApp (mensagem opcional), ou null se o telefone não é válido. */
export function linkWhatsappTexto(telefone: string | null | undefined, mensagem?: string): string | null {
  const tel = normalizarTelefone(telefone);
  if (!tel) return null;
  return mensagem ? `https://wa.me/${tel}?text=${encodeURIComponent(mensagem)}` : `https://wa.me/${tel}`;
}

export const mensagemRetorno = (nome: string, dias: number) =>
  `Oi, ${primeiroNome(nome)}! Já faz ${dias} dias do seu último atendimento. Vamos agendar sua manutenção?`;

export const mensagemAniversario = (nome: string) =>
  `Parabéns, ${primeiroNome(nome)}! Desejo um dia lindo para você.`;

/** "Hoje", "Amanhã" ou o dia da semana ("Segunda"). */
const diaRelativo = (data: string, hoje: string) =>
  data === hoje ? "Hoje" : data === somarDias(hoje, 1) ? "Amanhã" : diaSemana(data);

/**
 * Lembrete pedindo confirmação, no modelo que a Ana usa:
 *
 *   Olá Claudia, tudo bem? 🤎
 *   Este é um lembrete para o seu atendimento, dia (Amanhã) 7 de Dezembro às 08:30.
 *   Serviço: MF- GERAL
 *   *Posso confirmar?*        (negrito no WhatsApp)
 *   Obrigada 🫶
 */
export function mensagemConfirmacao(a: { cliente: string; servicos: string[]; data: string; hora: string | null; hoje?: string }) {
  const [, m, d] = a.data.split("-");
  const quando = `dia (${diaRelativo(a.data, a.hoje ?? hojeISO())}) ${Number(d)} de ${nomeDoMes(Number(m))}${a.hora ? ` às ${horaHM(a.hora)}` : ""}`;
  const servicos = a.servicos.map((s) => s.trim()).filter(Boolean);
  return [
    `Olá ${primeiroNome(a.cliente)}, tudo bem? 🤎`,
    `Este é um lembrete para o seu atendimento, ${quando}.`,
    ...(servicos.length > 0 ? [`${servicos.length > 1 ? "Serviços" : "Serviço"}: ${servicos.join(" + ")}`] : []),
    "*Posso confirmar?*",
    "Obrigada 🫶",
  ].join("\n");
}

/** Link de confirmação por WhatsApp, ou null se a cliente não tem telefone válido. */
export function linkWhatsapp(a: Parameters<typeof mensagemConfirmacao>[0] & { telefone: string | null | undefined }): string | null {
  return linkWhatsappTexto(a.telefone, mensagemConfirmacao(a));
}

/** "YYYY-MM-DD" + minutos desde 00:00 do dia → "YYYYMMDDTHHMMSS" (hora local, sem Z). */
const dataHoraGoogle = (data: string, min: number) => {
  const dia = somarDias(data, Math.floor(min / 1440));
  return `${dia.replace(/-/g, "")}T${horaDeMinutos(min % 1440).replace(":", "")}00`;
};

/** Link para criar o evento no Google Agenda, ou null se o agendamento não tem horário. */
export function linkGoogleAgenda(a: {
  servico: string;
  cliente: string;
  data: string;
  hora: string | null;
  duracaoMin: number;
  observacoes?: string | null;
}): string | null {
  if (!a.hora) return null;
  const inicio = minutos(a.hora);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${a.servico} — ${a.cliente}`,
    dates: `${dataHoraGoogle(a.data, inicio)}/${dataHoraGoogle(a.data, inicio + a.duracaoMin)}`,
    ctz: "America/Sao_Paulo",
  });
  const obs = a.observacoes?.trim();
  if (obs) params.set("details", obs);
  return `https://calendar.google.com/calendar/render?${params}`;
}
