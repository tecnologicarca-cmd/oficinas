-- Execute no Supabase SQL Editor antes de testar o cadastro.
CREATE TABLE IF NOT EXISTS public.veiculos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 oficina_id uuid NOT NULL REFERENCES public.oficinas(id) ON DELETE CASCADE,
 categoria_id text NOT NULL REFERENCES public.categorias_veiculos(id),
 placa text,
 marca text NOT NULL,
 modelo text NOT NULL,
 ano_fabricacao integer,
 ano_modelo integer,
 cor text,
 combustivel text,
 quilometragem integer,
 chassi text,
 numero_motor text,
 observacoes text,
 origem text NOT NULL DEFAULT 'manual',
 criado_em timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT veiculos_placa_formato CHECK (placa IS NULL OR placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
 CONSTRAINT veiculos_ano_fabricacao_check CHECK (ano_fabricacao IS NULL OR ano_fabricacao BETWEEN 1900 AND 2100),
 CONSTRAINT veiculos_ano_modelo_check CHECK (ano_modelo IS NULL OR ano_modelo BETWEEN 1900 AND 2100),
 CONSTRAINT veiculos_quilometragem_check CHECK (quilometragem IS NULL OR quilometragem >= 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS veiculos_placa_unica_por_oficina
 ON public.veiculos(oficina_id,placa) WHERE placa IS NOT NULL;
CREATE INDEX IF NOT EXISTS veiculos_oficina_idx ON public.veiculos(oficina_id);
ALTER TABLE public.veiculos ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE ON public.veiculos TO authenticated;
DROP POLICY IF EXISTS "Membros consultam veiculos" ON public.veiculos;
CREATE POLICY "Membros consultam veiculos" ON public.veiculos FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.oficina_usuarios ou WHERE ou.oficina_id=veiculos.oficina_id AND ou.usuario_id=(SELECT auth.uid())));
DROP POLICY IF EXISTS "Admins cadastram veiculos" ON public.veiculos;
CREATE POLICY "Admins cadastram veiculos" ON public.veiculos FOR INSERT TO authenticated
 WITH CHECK (EXISTS (SELECT 1 FROM public.oficina_usuarios ou WHERE ou.oficina_id=veiculos.oficina_id AND ou.usuario_id=(SELECT auth.uid()) AND ou.perfil='admin')
 AND EXISTS (SELECT 1 FROM public.oficina_categorias oc WHERE oc.oficina_id=veiculos.oficina_id AND oc.categoria_id=veiculos.categoria_id));
DROP POLICY IF EXISTS "Admins atualizam veiculos" ON public.veiculos;
CREATE POLICY "Admins atualizam veiculos" ON public.veiculos FOR UPDATE TO authenticated
 USING (EXISTS (SELECT 1 FROM public.oficina_usuarios ou WHERE ou.oficina_id=veiculos.oficina_id AND ou.usuario_id=(SELECT auth.uid()) AND ou.perfil='admin'))
 WITH CHECK (EXISTS (SELECT 1 FROM public.oficina_usuarios ou WHERE ou.oficina_id=veiculos.oficina_id AND ou.usuario_id=(SELECT auth.uid()) AND ou.perfil='admin')
 AND EXISTS (SELECT 1 FROM public.oficina_categorias oc WHERE oc.oficina_id=veiculos.oficina_id AND oc.categoria_id=veiculos.categoria_id));
