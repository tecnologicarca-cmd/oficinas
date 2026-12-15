-- SISTEMA OFICINAS
-- Estrutura inicial multi-oficina

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.oficinas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome_fantasia TEXT NOT NULL,
    razao_social TEXT,
    cnpj TEXT,
    telefone TEXT,
    whatsapp TEXT,
    email TEXT,
    endereco TEXT,
    cidade TEXT,
    estado TEXT,
    cep TEXT,
    logo_url TEXT,
    cor_primaria TEXT DEFAULT '#F58220',
    cor_secundaria TEXT DEFAULT '#202020',
    ativa BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.oficina_usuarios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    oficina_id UUID NOT NULL REFERENCES public.oficinas(id),
    usuario_id UUID NOT NULL REFERENCES auth.users(id),
    perfil TEXT DEFAULT 'admin',
    UNIQUE(oficina_id, usuario_id)
);

CREATE INDEX IF NOT EXISTS idx_oficina_usuarios_usuario
ON public.oficina_usuarios(usuario_id);

ALTER TABLE public.oficinas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oficina_usuarios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios visualizam suas oficinas"
ON public.oficinas
FOR SELECT TO authenticated
USING (
    id IN (
        SELECT oficina_id
        FROM public.oficina_usuarios
        WHERE usuario_id = (SELECT auth.uid())
    )
);

CREATE POLICY "Usuarios visualizam seus vinculos"
ON public.oficina_usuarios
FOR SELECT TO authenticated
USING (usuario_id = (SELECT auth.uid()));

-- Primeira oficina
INSERT INTO public.oficinas (
    nome_fantasia,
    cor_primaria,
    cor_secundaria
)
SELECT
    '247 Garage Motorcycle Service',
    '#F58220',
    '#202020'
WHERE NOT EXISTS (
    SELECT 1 FROM public.oficinas
    WHERE nome_fantasia = '247 Garage Motorcycle Service'
);
