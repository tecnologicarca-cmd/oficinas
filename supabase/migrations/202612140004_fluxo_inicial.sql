-- Uma vez no SQL Editor, antes de usar a nova interface.
ALTER TABLE public.oficinas ADD COLUMN IF NOT EXISTS configuracao_concluida boolean NOT NULL DEFAULT false;
-- Nao marcar oficinas existentes automaticamente: o administrador confirma a configuracao no proximo salvamento.
