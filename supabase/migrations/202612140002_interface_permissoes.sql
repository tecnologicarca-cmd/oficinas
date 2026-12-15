-- Execute no SQL Editor do Supabase antes de usar a tela.
-- Estrutura existente: public.oficinas, public.oficina_usuarios.
-- Acesso de edicao restrito aos administradores da propria oficina.
DROP POLICY IF EXISTS "Administradores atualizam oficina" ON public.oficinas;
CREATE POLICY "Administradores atualizam oficina"
ON public.oficinas FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.oficina_usuarios ou
  WHERE ou.oficina_id = oficinas.id
    AND ou.usuario_id = (SELECT auth.uid())
    AND ou.perfil = 'admin'
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.oficina_usuarios ou
  WHERE ou.oficina_id = oficinas.id
    AND ou.usuario_id = (SELECT auth.uid())
    AND ou.perfil = 'admin'
));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('logos-oficinas', 'logos-oficinas', false, 2097152,
        ARRAY['image/png','image/jpeg','image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = false, file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/png','image/jpeg','image/webp'];

DROP POLICY IF EXISTS "Admin envia logo" ON storage.objects;
CREATE POLICY "Admin envia logo" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'logos-oficinas'
  AND EXISTS (
    SELECT 1 FROM public.oficina_usuarios ou
    WHERE ou.oficina_id::text = (storage.foldername(name))[1]
      AND ou.usuario_id = (SELECT auth.uid())
      AND ou.perfil = 'admin'
  )
);

DROP POLICY IF EXISTS "Membros leem logo" ON storage.objects;
CREATE POLICY "Membros leem logo" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'logos-oficinas'
  AND EXISTS (
    SELECT 1 FROM public.oficina_usuarios ou
    WHERE ou.oficina_id::text = (storage.foldername(name))[1]
      AND ou.usuario_id = (SELECT auth.uid())
  )
);
