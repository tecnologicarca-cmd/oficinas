-- 202612140010_orcamentos.sql
-- Orcamentos com itens de servico (mao de obra) e peca. Execute no Supabase SQL Editor.
CREATE TABLE IF NOT EXISTS public.orcamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  oficina_id uuid NOT NULL REFERENCES public.oficinas(id) ON DELETE CASCADE,
  numero integer NOT NULL,
  veiculo_id uuid REFERENCES public.veiculos(id) ON DELETE SET NULL,
  placa text,
  marca text,
  modelo text,
  ano_fabricacao integer,
  ano_modelo integer,
  cliente_nome text,
  cliente_telefone text,
  observacoes text,
  status text NOT NULL DEFAULT 'rascunho',
  total_servicos numeric(12,2) NOT NULL DEFAULT 0,
  total_pecas numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) GENERATED ALWAYS AS (total_servicos + total_pecas) STORED,
  criado_por uuid DEFAULT auth.uid(),
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  enviado_em timestamptz,
  CONSTRAINT orcamentos_status_check CHECK (status IN ('rascunho','enviado','aprovado','recusado','convertido')),
  CONSTRAINT orcamentos_placa_formato CHECK (placa IS NULL OR placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  CONSTRAINT orcamentos_anos_check CHECK ((ano_fabricacao IS NULL OR ano_fabricacao BETWEEN 1900 AND 2100) AND (ano_modelo IS NULL OR ano_modelo BETWEEN 1900 AND 2100)),
  CONSTRAINT orcamentos_numero_unico UNIQUE (oficina_id, numero)
);
CREATE INDEX IF NOT EXISTS orcamentos_oficina_data_idx ON public.orcamentos(oficina_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS orcamentos_oficina_placa_idx ON public.orcamentos(oficina_id, placa);

CREATE TABLE IF NOT EXISTS public.orcamento_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  orcamento_id uuid NOT NULL REFERENCES public.orcamentos(id) ON DELETE CASCADE,
  oficina_id uuid NOT NULL REFERENCES public.oficinas(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('servico','peca')),
  descricao text NOT NULL CHECK (length(trim(descricao)) > 0),
  quantidade numeric(10,3) NOT NULL CHECK (quantidade > 0),
  valor_unitario numeric(12,2) NOT NULL CHECK (valor_unitario >= 0),
  total numeric(12,2) GENERATED ALWAYS AS (round(quantidade * valor_unitario, 2)) STORED,
  ordem integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS orcamento_itens_orcamento_idx ON public.orcamento_itens(orcamento_id);

ALTER TABLE public.orcamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orcamento_itens ENABLE ROW LEVEL SECURITY;
-- Leitura direta; gravacao somente pelas funcoes abaixo (com verificacao de vinculo).
REVOKE ALL ON public.orcamentos, public.orcamento_itens FROM anon, authenticated;
GRANT SELECT ON public.orcamentos, public.orcamento_itens TO authenticated;

DROP POLICY IF EXISTS "Membros leem orcamentos" ON public.orcamentos;
CREATE POLICY "Membros leem orcamentos" ON public.orcamentos FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.oficina_usuarios ou WHERE ou.oficina_id=orcamentos.oficina_id AND ou.usuario_id=(SELECT auth.uid())));
DROP POLICY IF EXISTS "Membros leem itens de orcamento" ON public.orcamento_itens;
CREATE POLICY "Membros leem itens de orcamento" ON public.orcamento_itens FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.oficina_usuarios ou WHERE ou.oficina_id=orcamento_itens.oficina_id AND ou.usuario_id=(SELECT auth.uid())));

CREATE OR REPLACE FUNCTION public.salvar_orcamento(p_orcamento jsonb, p_itens jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_oficina uuid := NULLIF(p_orcamento->>'oficina_id','')::uuid;
  v_id uuid := NULLIF(p_orcamento->>'id','')::uuid;
  v_veiculo uuid := NULLIF(p_orcamento->>'veiculo_id','')::uuid;
  v_placa text := NULLIF(upper(regexp_replace(coalesce(p_orcamento->>'placa',''),'[^A-Za-z0-9]','','g')),'');
  v_marca text := NULLIF(trim(coalesce(p_orcamento->>'marca','')),'');
  v_modelo text := NULLIF(trim(coalesce(p_orcamento->>'modelo','')),'');
  v_ano_fab integer := NULLIF(trim(coalesce(p_orcamento->>'ano_fabricacao','')),'')::integer;
  v_ano_mod integer := NULLIF(trim(coalesce(p_orcamento->>'ano_modelo','')),'')::integer;
  v_cliente text := NULLIF(trim(coalesce(p_orcamento->>'cliente_nome','')),'');
  v_tel text := NULLIF(regexp_replace(coalesce(p_orcamento->>'cliente_telefone',''),'[^0-9]','','g'),'');
  v_obs text := NULLIF(trim(coalesce(p_orcamento->>'observacoes','')),'');
  v_numero integer;
  v_status text;
BEGIN
  IF v_user IS NULL OR v_oficina IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.oficina_usuarios WHERE oficina_id=v_oficina AND usuario_id=v_user) THEN
    RAISE EXCEPTION 'Sem permissao para esta oficina.';
  END IF;
  IF jsonb_typeof(p_itens) IS DISTINCT FROM 'array' OR jsonb_array_length(p_itens)=0 THEN
    RAISE EXCEPTION 'Inclua ao menos um servico ou peca.';
  END IF;
  IF v_placa IS NULL AND v_modelo IS NULL THEN
    RAISE EXCEPTION 'Informe a placa ou o modelo da moto.';
  END IF;
  IF v_veiculo IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.veiculos WHERE id=v_veiculo AND oficina_id=v_oficina) THEN
    v_veiculo := NULL;
  END IF;

  IF v_id IS NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('orcamento:' || v_oficina::text));
    SELECT coalesce(max(numero),0)+1 INTO v_numero FROM public.orcamentos WHERE oficina_id=v_oficina;
    INSERT INTO public.orcamentos(oficina_id,numero,veiculo_id,placa,marca,modelo,ano_fabricacao,ano_modelo,cliente_nome,cliente_telefone,observacoes,criado_por)
    VALUES (v_oficina,v_numero,v_veiculo,v_placa,v_marca,v_modelo,v_ano_fab,v_ano_mod,v_cliente,v_tel,v_obs,v_user)
    RETURNING id,status INTO v_id,v_status;
  ELSE
    UPDATE public.orcamentos SET veiculo_id=v_veiculo,placa=v_placa,marca=v_marca,modelo=v_modelo,ano_fabricacao=v_ano_fab,ano_modelo=v_ano_mod,
      cliente_nome=v_cliente,cliente_telefone=v_tel,observacoes=v_obs,atualizado_em=now()
    WHERE id=v_id AND oficina_id=v_oficina AND status IN ('rascunho','enviado')
    RETURNING numero,status INTO v_numero,v_status;
    IF NOT FOUND THEN RAISE EXCEPTION 'Orcamento nao encontrado ou ja aprovado.'; END IF;
    DELETE FROM public.orcamento_itens WHERE orcamento_id=v_id;
  END IF;

  INSERT INTO public.orcamento_itens(orcamento_id,oficina_id,tipo,descricao,quantidade,valor_unitario,ordem)
  SELECT v_id,v_oficina,t.x->>'tipo',trim(t.x->>'descricao'),(t.x->>'quantidade')::numeric,(t.x->>'valor_unitario')::numeric,t.ord::integer
  FROM jsonb_array_elements(p_itens) WITH ORDINALITY AS t(x,ord);

  UPDATE public.orcamentos SET
    total_servicos=coalesce((SELECT sum(i.total) FROM public.orcamento_itens i WHERE i.orcamento_id=v_id AND i.tipo='servico'),0),
    total_pecas=coalesce((SELECT sum(i.total) FROM public.orcamento_itens i WHERE i.orcamento_id=v_id AND i.tipo='peca'),0)
  WHERE id=v_id;

  RETURN jsonb_build_object('id',v_id,'numero',v_numero,'status',v_status);
END;
$$;

CREATE OR REPLACE FUNCTION public.marcar_orcamento_enviado(p_id uuid, p_nome text, p_telefone text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tel text := regexp_replace(coalesce(p_telefone,''),'[^0-9]','','g');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sem permissao.'; END IF;
  IF coalesce(trim(p_nome),'')='' OR length(v_tel) NOT IN (10,11) THEN
    RAISE EXCEPTION 'Informe nome e telefone com DDD.';
  END IF;
  UPDATE public.orcamentos o SET cliente_nome=trim(p_nome),cliente_telefone=v_tel,
    status=CASE WHEN o.status='rascunho' THEN 'enviado' ELSE o.status END,
    enviado_em=now(),atualizado_em=now()
  WHERE o.id=p_id AND EXISTS (SELECT 1 FROM public.oficina_usuarios ou WHERE ou.oficina_id=o.oficina_id AND ou.usuario_id=auth.uid());
  IF NOT FOUND THEN RAISE EXCEPTION 'Orcamento nao encontrado.'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.salvar_orcamento(jsonb,jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.marcar_orcamento_enviado(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_orcamento(jsonb,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.marcar_orcamento_enviado(uuid,text,text) TO authenticated;

NOTIFY pgrst, 'reload schema';

SELECT 'orcamentos' AS tabela, count(*) FROM public.orcamentos
UNION ALL SELECT 'orcamento_itens', count(*) FROM public.orcamento_itens;
