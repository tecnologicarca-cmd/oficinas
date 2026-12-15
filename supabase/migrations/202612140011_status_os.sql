-- 202612140011_status_os.sql
-- Situacoes do orcamento/OS: orcamento vira OS apos autorizacao do cliente.
ALTER TABLE public.orcamentos DROP CONSTRAINT IF EXISTS orcamentos_status_check;
ALTER TABLE public.orcamentos
  ADD COLUMN IF NOT EXISTS numero_os integer,
  ADD COLUMN IF NOT EXISTS os_aberta_em timestamptz,
  ADD COLUMN IF NOT EXISTS entregue_em timestamptz,
  ADD COLUMN IF NOT EXISTS status_em timestamptz NOT NULL DEFAULT now();
UPDATE public.orcamentos SET status='aguardando_autorizacao' WHERE status='enviado';
UPDATE public.orcamentos SET status='em_servico' WHERE status IN ('aprovado','convertido');
ALTER TABLE public.orcamentos ADD CONSTRAINT orcamentos_status_check CHECK (status IN
  ('rascunho','aguardando_autorizacao','recusado','em_servico','aguardando_pecas','pronto','aguardando_retirada','entregue'));
CREATE UNIQUE INDEX IF NOT EXISTS orcamentos_numero_os_unico ON public.orcamentos(oficina_id,numero_os) WHERE numero_os IS NOT NULL;
CREATE INDEX IF NOT EXISTS orcamentos_oficina_status_idx ON public.orcamentos(oficina_id,status);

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
    WHERE id=v_id AND oficina_id=v_oficina AND status NOT IN ('entregue','recusado')
    RETURNING numero,status INTO v_numero,v_status;
    IF NOT FOUND THEN RAISE EXCEPTION 'Orcamento nao encontrado, entregue ou recusado.'; END IF;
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
    status=CASE WHEN o.status='rascunho' THEN 'aguardando_autorizacao' ELSE o.status END,
    status_em=CASE WHEN o.status='rascunho' THEN now() ELSE o.status_em END,
    enviado_em=now(),atualizado_em=now()
  WHERE o.id=p_id AND EXISTS (SELECT 1 FROM public.oficina_usuarios ou WHERE ou.oficina_id=o.oficina_id AND ou.usuario_id=auth.uid());
  IF NOT FOUND THEN RAISE EXCEPTION 'Orcamento nao encontrado.'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.alterar_status_orcamento(p_id uuid, p_status text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_atual text;
  v_oficina uuid;
  v_os integer;
  v_ok boolean;
BEGIN
  SELECT o.status,o.oficina_id,o.numero_os INTO v_atual,v_oficina,v_os
  FROM public.orcamentos o
  WHERE o.id=p_id AND EXISTS (SELECT 1 FROM public.oficina_usuarios ou WHERE ou.oficina_id=o.oficina_id AND ou.usuario_id=auth.uid())
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Orcamento nao encontrado.'; END IF;

  v_ok := (v_atual,p_status) IN (
    ('rascunho','em_servico'),('rascunho','recusado'),('rascunho','aguardando_autorizacao'),
    ('aguardando_autorizacao','em_servico'),('aguardando_autorizacao','recusado'),
    ('em_servico','aguardando_pecas'),('em_servico','pronto'),
    ('aguardando_pecas','em_servico'),('aguardando_pecas','pronto'),
    ('pronto','aguardando_retirada'),('pronto','entregue'),('pronto','em_servico'),
    ('aguardando_retirada','entregue'),
    ('recusado','rascunho'));
  IF NOT v_ok THEN RAISE EXCEPTION 'Mudanca de situacao nao permitida: % para %', v_atual, p_status; END IF;

  IF p_status='em_servico' AND v_os IS NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('os:' || v_oficina::text));
    SELECT coalesce(max(numero_os),0)+1 INTO v_os FROM public.orcamentos WHERE oficina_id=v_oficina;
    UPDATE public.orcamentos SET numero_os=v_os, os_aberta_em=now() WHERE id=p_id;
  END IF;

  UPDATE public.orcamentos SET status=p_status, status_em=now(), atualizado_em=now(),
    entregue_em=CASE WHEN p_status='entregue' THEN now() ELSE entregue_em END
  WHERE id=p_id;

  RETURN jsonb_build_object('status',p_status,'numero_os',v_os);
END;
$$;

REVOKE ALL ON FUNCTION public.salvar_orcamento(jsonb,jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.marcar_orcamento_enviado(uuid,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.alterar_status_orcamento(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_orcamento(jsonb,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.marcar_orcamento_enviado(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.alterar_status_orcamento(uuid,text) TO authenticated;

NOTIFY pgrst, 'reload schema';

SELECT status, count(*) FROM public.orcamentos GROUP BY status;
