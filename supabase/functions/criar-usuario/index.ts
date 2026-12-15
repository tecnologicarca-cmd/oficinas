import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (b: any, s = 200) => { if (b?.erro) console.error('criar-usuario', b.erro, b.detalhe ?? ''); return new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } }) }
const PERFIS = ['admin', 'gerente', 'caixa', 'mecanico']

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ erro: 'metodo_invalido' }, 405)
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const authHeader = req.headers.get('Authorization') ?? ''
    const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } })
    const { data: ud, error: eu } = await userClient.auth.getUser()
    if (eu || !ud?.user) return json({ erro: 'nao_autenticado' })

    const b = await req.json().catch(() => ({}))
    const oficina_id = String(b.oficina_id ?? '')
    const nome = String(b.nome ?? '').trim().slice(0, 80)
    const email = String(b.email ?? '').trim().toLowerCase()
    const senha = String(b.senha ?? '')
    const perfil = String(b.perfil ?? '')
    if (!oficina_id || !nome || !/^\S+@\S+\.\S+$/.test(email) || !PERFIS.includes(perfil)) return json({ erro: 'dados_invalidos' })
    if (senha.length < 8) return json({ erro: 'senha_curta' })

    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: meuPerfil, error: ep } = await userClient.rpc('meu_perfil', { p_oficina: oficina_id })
    if (ep) return json({ erro: 'falha_verificar_perfil', detalhe: ep.message })
    if (meuPerfil !== 'admin') return json({ erro: 'sem_permissao', detalhe: 'perfil=' + String(meuPerfil) })

    const { data: novo, error: ec } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { nome } })
    if (ec || !novo?.user) {
      const m = String(ec?.message ?? '')
      return json({ erro: /already|registered|exists/i.test(m) ? 'email_existente' : 'falha_criar_usuario', detalhe: m })
    }
    const { error: ei } = await admin.from('oficina_usuarios').insert({ oficina_id, usuario_id: novo.user.id, perfil, nome })
    if (ei) {
      await admin.auth.admin.deleteUser(novo.user.id)
      return json({ erro: 'falha_vinculo', detalhe: ei.message })
    }
    return json({ ok: true, usuario_id: novo.user.id })
  } catch (e) {
    return json({ erro: 'interno', detalhe: String(e) })
  }
})
