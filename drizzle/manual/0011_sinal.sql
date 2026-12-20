-- 0011_sinal.sql
-- Sinal: dinheiro que a cliente manda antes para segurar o horário.
-- Cada atendimento pode ter o seu sinal: valor, forma, quem recebeu (Ana ou a dona) e a data.
-- No concluir, o app usa o sinal como a primeira parte do pagamento. Em falta ou cancelamento,
-- o sinal fica (e entra na divisão) a não ser que a Ana marque que devolveu (sinal_devolvido_em).
-- Em configuracoes: o valor padrão do sinal e a chave Pix (para a mensagem de cobrança).
-- Aplicar no SQL editor do Lovable Cloud ANTES de publicar o código. Pode rodar de novo sem erro.

BEGIN;

ALTER TABLE public.atendimentos
  ADD COLUMN IF NOT EXISTS sinal_valor numeric(10,2) CHECK (sinal_valor IS NULL OR sinal_valor > 0),
  ADD COLUMN IF NOT EXISTS sinal_forma text,
  ADD COLUMN IF NOT EXISTS sinal_recebedor text,
  ADD COLUMN IF NOT EXISTS sinal_em date,
  ADD COLUMN IF NOT EXISTS sinal_devolvido_em date;

-- Sinal completo ou nenhum: com valor, precisa de forma, quem recebeu e data;
-- sem valor, nada de sinal (nem devolução).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'atendimentos_sinal_check') THEN
    ALTER TABLE public.atendimentos ADD CONSTRAINT atendimentos_sinal_check CHECK (
      (sinal_valor IS NULL AND sinal_forma IS NULL AND sinal_recebedor IS NULL
        AND sinal_em IS NULL AND sinal_devolvido_em IS NULL)
      OR (sinal_valor IS NOT NULL
        AND sinal_forma IS NOT NULL AND sinal_forma IN ('pix', 'dinheiro', 'debito', 'credito')
        AND sinal_recebedor IS NOT NULL AND sinal_recebedor IN ('ana', 'simone')
        AND sinal_em IS NOT NULL)
    );
  END IF;
END $$;

ALTER TABLE public.configuracoes
  ADD COLUMN IF NOT EXISTS sinal_padrao numeric(10,2) CHECK (sinal_padrao IS NULL OR sinal_padrao > 0),
  ADD COLUMN IF NOT EXISTS chave_pix text CHECK (chave_pix IS NULL OR char_length(chave_pix) <= 140);

COMMIT;
