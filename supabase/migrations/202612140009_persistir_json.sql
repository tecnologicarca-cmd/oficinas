-- Persistir o JSON bruto antes do cadastro do veiculo. Somente o autor da reserva pode gravar.
CREATE OR REPLACE FUNCTION public.salvar_resposta_consulta_placa(p_id uuid,p_resposta jsonb,p_http integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR p_resposta IS NULL OR p_http<>200 THEN RETURN false; END IF;
 UPDATE public.consultas_placas SET resposta_api=p_resposta,codigo_http=p_http
 WHERE id=p_id AND usuario_id=auth.uid() AND estado='reservada';
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.salvar_resposta_consulta_placa(uuid,jsonb,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.salvar_resposta_consulta_placa(uuid,jsonb,integer) TO authenticated;
