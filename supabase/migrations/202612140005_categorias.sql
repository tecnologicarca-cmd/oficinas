-- Execute no SQL Editor do Supabase antes de testar a tela.
CREATE TABLE IF NOT EXISTS public.categorias_veiculos (
 id text PRIMARY KEY,
 nome text NOT NULL,
 ordem integer NOT NULL DEFAULT 0
);
INSERT INTO public.categorias_veiculos (id,nome,ordem) VALUES
 ('motocicletas','Motocicletas',1),('automoveis','Automoveis',2),
 ('suv_utilitarios','SUVs e utilitarios',3),('vans','Vans',4),
 ('caminhoes','Caminhoes',5),('onibus','Onibus',6),
 ('ciclomotores','Ciclomotores',7),('maquinas_agricolas','Maquinas agricolas',8),
 ('maquinas_pesadas','Maquinas pesadas',9),('bicicletas','Bicicletas',10),
 ('outros','Outros equipamentos',11)
ON CONFLICT (id) DO UPDATE SET nome=EXCLUDED.nome, ordem=EXCLUDED.ordem;
CREATE TABLE IF NOT EXISTS public.oficina_categorias (
 oficina_id uuid NOT NULL REFERENCES public.oficinas(id) ON DELETE CASCADE,
 categoria_id text NOT NULL REFERENCES public.categorias_veiculos(id),
 PRIMARY KEY (oficina_id,categoria_id)
);
ALTER TABLE public.categorias_veiculos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oficina_categorias ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.categorias_veiculos TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.oficina_categorias TO authenticated;
DROP POLICY IF EXISTS "Categorias disponiveis" ON public.categorias_veiculos;
CREATE POLICY "Categorias disponiveis" ON public.categorias_veiculos
FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Ler categorias da oficina" ON public.oficina_categorias;
CREATE POLICY "Ler categorias da oficina" ON public.oficina_categorias
FOR SELECT TO authenticated USING (
 EXISTS (SELECT 1 FROM public.oficina_usuarios ou WHERE ou.oficina_id=oficina_categorias.oficina_id AND ou.usuario_id=(SELECT auth.uid()))
);
DROP POLICY IF EXISTS "Admin insere categorias" ON public.oficina_categorias;
CREATE POLICY "Admin insere categorias" ON public.oficina_categorias
FOR INSERT TO authenticated WITH CHECK (
 EXISTS (SELECT 1 FROM public.oficina_usuarios ou WHERE ou.oficina_id=oficina_categorias.oficina_id AND ou.usuario_id=(SELECT auth.uid()) AND ou.perfil='admin')
);
DROP POLICY IF EXISTS "Admin remove categorias" ON public.oficina_categorias;
CREATE POLICY "Admin remove categorias" ON public.oficina_categorias
FOR DELETE TO authenticated USING (
 EXISTS (SELECT 1 FROM public.oficina_usuarios ou WHERE ou.oficina_id=oficina_categorias.oficina_id AND ou.usuario_id=(SELECT auth.uid()) AND ou.perfil='admin')
);
-- Inicializar a primeira oficina sem alterar outras oficinas.
INSERT INTO public.oficina_categorias (oficina_id,categoria_id)
SELECT id,'motocicletas' FROM public.oficinas
WHERE nome_fantasia='247 Garage Motorcycle Service'
AND NOT EXISTS (SELECT 1 FROM public.oficina_categorias oc WHERE oc.oficina_id=oficinas.id)
ON CONFLICT DO NOTHING;
