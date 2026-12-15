-- Execute antes de publicar a funcao. Limites: 10 por oficina/dia e 20 globais/dia.
CREATE TABLE IF NOT EXISTS public.consultas_placas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 oficina_id uuid NOT NULL REFERENCES public.oficinas(id) ON DELETE CASCADE,
 placa text NOT NULL,
 usuario_id uuid NOT NULL REFERENCES auth.users(id),
 estado text NOT NULL DEFAULT 'reservada' CHECK (estado IN ('reservada','concluida','sem_dados','falha','expirada')),
 custo_estimado numeric(8,2) NOT NULL DEFAULT 0.10,
 criado_em timestamptz NOT NULL DEFAULT now(),
 finalizado_em timestamptz
);
CREATE INDEX IF NOT EXISTS consultas_placas_dia_idx ON public.consultas_placas(criado_em,oficina_id);
CREATE UNIQUE INDEX IF NOT EXISTS consultas_placas_reserva_unica ON public.consultas_placas(oficina_id,placa) WHERE estado='reservada';
ALTER TABLE public.consultas_placas ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.consultas_placas TO authenticated;
DROP POLICY IF EXISTS "Membros veem consultas" ON public.consultas_placas;
CREATE POLICY "Membros veem consultas" ON public.consultas_placas FOR SELECT TO authenticated USING (
 EXISTS(SELECT 1 FROM public.oficina_usuarios ou WHERE ou.oficina_id=consultas_placas.oficina_id AND ou.usuario_id=(SELECT auth.uid()))
);
-- A reserva e atomica, nao acessivel diretamente por INSERT ao usuario.
CREATE OR REPLACE FUNCTION public.reservar_consulta_placa(p_oficina uuid,p_placa text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_user uuid := auth.uid(); v_id uuid; v_count integer; v_global integer;
BEGIN
 IF v_user IS NULL OR NOT EXISTS(SELECT 1 FROM public.oficina_usuarios WHERE oficina_id=p_oficina AND usuario_id=v_user AND perfil='admin') THEN
   RETURN jsonb_build_object('status','negado');
 END IF;
 IF p_placa !~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$' THEN RETURN jsonb_build_object('status','placa_invalida'); END IF;
 -- Serializa reservas para aplicar limite global sem corrida.
 PERFORM pg_advisory_xact_lock(714247);
 IF EXISTS(SELECT 1 FROM public.veiculos WHERE oficina_id=p_oficina AND placa=p_placa) THEN
   RETURN jsonb_build_object('status','ja_existe');
 END IF;
 UPDATE public.consultas_placas SET estado='expirada',finalizado_em=now()
 WHERE estado='reservada' AND criado_em < now()-interval '3 minutes';
 IF EXISTS(SELECT 1 FROM public.consultas_placas WHERE oficina_id=p_oficina AND placa=p_placa AND estado='reservada') THEN
   RETURN jsonb_build_object('status','em_andamento');
 END IF;
 SELECT count(*) INTO v_count FROM public.consultas_placas WHERE oficina_id=p_oficina AND criado_em >= date_trunc('day',now()) ;
 SELECT count(*) INTO v_global FROM public.consultas_placas WHERE criado_em >= date_trunc('day',now()) ;
 IF v_count >= 10 OR v_global >= 20 THEN RETURN jsonb_build_object('status','limite_diario'); END IF;
 INSERT INTO public.consultas_placas(oficina_id,placa,usuario_id) VALUES(p_oficina,p_placa,v_user) RETURNING id INTO v_id;
 RETURN jsonb_build_object('status','reservada','id',v_id);
END $$;
REVOKE ALL ON FUNCTION public.reservar_consulta_placa(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reservar_consulta_placa(uuid,text) TO authenticated;
