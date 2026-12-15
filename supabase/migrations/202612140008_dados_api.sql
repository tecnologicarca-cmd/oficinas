-- Preserva o retorno integral da API e impede nova consulta automatica de placas ja consultadas.
ALTER TABLE public.consultas_placas ADD COLUMN IF NOT EXISTS resposta_api jsonb;
ALTER TABLE public.consultas_placas ADD COLUMN IF NOT EXISTS codigo_http integer;
ALTER TABLE public.consultas_placas ADD COLUMN IF NOT EXISTS erro_interno text;
ALTER TABLE public.veiculos ADD COLUMN IF NOT EXISTS dados_api jsonb;
-- A consulta antiga ficou pendente. Nao apagar nem cobrar novamente.
UPDATE public.consultas_placas SET estado='falha', finalizado_em=now(), erro_interno='Resposta anterior nao armazenada; nao repetir automaticamente'
WHERE placa='RBC1E61' AND estado='reservada';
CREATE OR REPLACE FUNCTION public.finalizar_consulta_placa(p_id uuid,p_estado text,p_resposta jsonb DEFAULT NULL,p_http integer DEFAULT NULL,p_erro text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR p_estado NOT IN ('concluida','sem_dados','falha') THEN RETURN false; END IF;
 UPDATE public.consultas_placas SET estado=p_estado,resposta_api=p_resposta,codigo_http=p_http,erro_interno=left(p_erro,500),finalizado_em=now()
 WHERE id=p_id AND usuario_id=auth.uid() AND estado='reservada';
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.finalizar_consulta_placa(uuid,text,jsonb,integer,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.finalizar_consulta_placa(uuid,text,jsonb,integer,text) TO authenticated;
-- Substitui reserva anterior, mantendo os limites diarios e evitando nova cobranca de placas ja consultadas.
CREATE OR REPLACE FUNCTION public.reservar_consulta_placa(p_oficina uuid,p_placa text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_user uuid:=auth.uid(); v_id uuid; v_count integer; v_global integer;
BEGIN
 IF v_user IS NULL OR NOT EXISTS(SELECT 1 FROM public.oficina_usuarios WHERE oficina_id=p_oficina AND usuario_id=v_user AND perfil='admin') THEN RETURN jsonb_build_object('status','negado'); END IF;
 IF p_placa !~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$' THEN RETURN jsonb_build_object('status','placa_invalida'); END IF;
 PERFORM pg_advisory_xact_lock(714247);
 IF EXISTS(SELECT 1 FROM public.veiculos WHERE oficina_id=p_oficina AND placa=p_placa) THEN RETURN jsonb_build_object('status','ja_existe'); END IF;
 IF EXISTS(SELECT 1 FROM public.consultas_placas WHERE oficina_id=p_oficina AND placa=p_placa) THEN RETURN jsonb_build_object('status','ja_consultada'); END IF;
 SELECT count(*) INTO v_count FROM public.consultas_placas WHERE oficina_id=p_oficina AND criado_em>=date_trunc('day',now());
 SELECT count(*) INTO v_global FROM public.consultas_placas WHERE criado_em>=date_trunc('day',now());
 IF v_count>=10 OR v_global>=20 THEN RETURN jsonb_build_object('status','limite_diario'); END IF;
 INSERT INTO public.consultas_placas(oficina_id,placa,usuario_id) VALUES(p_oficina,p_placa,v_user) RETURNING id INTO v_id;
 RETURN jsonb_build_object('status','reservada','id',v_id);
END $$;
REVOKE ALL ON FUNCTION public.reservar_consulta_placa(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reservar_consulta_placa(uuid,text) TO authenticated;
