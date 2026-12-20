-- 0012: confirmação do agendamento pelo WhatsApp.
--
-- lembrete_enviado_em: quando a Ana tocou em "Confirmar por WhatsApp" (a mensagem pergunta
--   "Posso confirmar?"; a cliente ainda não respondeu).
-- confirmado_em: quando a Ana marcou que a cliente confirmou.
-- Remarcar (mudar data ou hora) apaga os dois: a cliente confirmou o horário antigo.
--
-- Aplicar no SQL editor do Lovable Cloud. Pode rodar de novo sem erro.

BEGIN;

ALTER TABLE public.atendimentos
  ADD COLUMN IF NOT EXISTS lembrete_enviado_em timestamptz,
  ADD COLUMN IF NOT EXISTS confirmado_em timestamptz;

CREATE OR REPLACE FUNCTION public.limpar_confirmacao_ao_remarcar()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.data IS DISTINCT FROM OLD.data OR NEW.hora IS DISTINCT FROM OLD.hora THEN
    NEW.lembrete_enviado_em := NULL;
    NEW.confirmado_em := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS limpar_confirmacao_ao_remarcar ON public.atendimentos;
CREATE TRIGGER limpar_confirmacao_ao_remarcar
  BEFORE UPDATE OF data, hora ON public.atendimentos
  FOR EACH ROW EXECUTE FUNCTION public.limpar_confirmacao_ao_remarcar();

COMMIT;
