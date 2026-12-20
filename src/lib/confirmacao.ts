/** Colunas da confirmação pelo WhatsApp (SQL 0012). */
export type CamposConfirmacao = { lembrete_enviado_em?: string | null; confirmado_em?: string | null };

/** O banco já tem as colunas da confirmação (SQL 0012 aplicado)? Antes disso, o botão só abre o WhatsApp. */
export const temConfirmacaoNoBanco = (linha: object | null | undefined) => !!linha && "confirmado_em" in linha;

/**
 * Só agendado mostra a confirmação: "enviado" = a Ana mandou o lembrete e a cliente ainda não
 * respondeu; "confirmado" = a Ana marcou que ela confirmou.
 */
export function estadoConfirmacao(a: CamposConfirmacao & { status: string }): "confirmado" | "enviado" | null {
  if (a.status !== "agendado") return null;
  if (a.confirmado_em) return "confirmado";
  if (a.lembrete_enviado_em) return "enviado";
  return null;
}
