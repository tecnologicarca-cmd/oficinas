import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import TopBar from './TopBar'
import BottomNav from './BottomNav'

export const PERFIS=[
  {id:'admin',nome:'Gerente (acesso total)',d:'Tudo, inclusive usuários e ajustes da loja.'},
  {id:'gerente',nome:'Gerente',d:'Orçamentos, OS, veículos, clientes e valores.'},
  {id:'caixa',nome:'Caixa',d:'Recebimentos, PDV e consulta de orçamentos e OS.'},
  {id:'mecanico',nome:'Mecânico',d:'OS e andamento dos serviços, sem custos e financeiro.'}
]
const erros={sem_permissao:'Somente o Gerente com acesso total pode gerenciar usuários.',email_existente:'Este e-mail já possui conta no sistema.',ultimo_admin:'A oficina precisa ter pelo menos um Gerente com acesso total.',senha_curta:'A senha provisória precisa ter pelo menos 8 caracteres.',dados_invalidos:'Preencha nome, e-mail válido e nível de acesso.',nao_autenticado:'Sessão expirada. Entre novamente.',perfil_invalido:'Nível de acesso inválido.'}
const msgErro=(e,det)=>{const m=String(e?.message||e||'');const k=Object.keys(erros).find(x=>m.includes(x));return (k?erros[k]:(m||'Erro inesperado.'))+(det?' Detalhe: '+det:'')}
const vazio={nome:'',email:'',senha:'',perfil:'mecanico'}

export default function Usuarios({perfil,officeId,office,brandMark,titulo,subtitulo,onBack,onHome,onVehicles,onOrcamentos,onSettings}){
  const [lista,setLista]=useState([])
  const [meuId,setMeuId]=useState(null)
  const [form,setForm]=useState(vazio)
  const [busy,setBusy]=useState(false)
  const [aviso,setAviso]=useState('')
  const [negado,setNegado]=useState(false)
  async function carregar(){
    const {data,error}=await supabase.rpc('listar_usuarios_oficina',{p_oficina:officeId})
    if(error){if(String(error.message).includes('sem_permissao'))setNegado(true);else setAviso(msgErro(error));return}
    setLista(data||[])
  }
  useEffect(()=>{
    supabase.auth.getUser().then(({data})=>setMeuId(data?.user?.id||null))
    carregar()
  },[officeId])
  const upd=(k,v)=>setForm(f=>({...f,[k]:v}))
  async function criar(e){
    e.preventDefault()
    const nome=form.nome.trim(),email=form.email.trim().toLowerCase()
    if(!nome||!/^\S+@\S+\.\S+$/.test(email)){setAviso(erros.dados_invalidos);return}
    if(form.senha.length<8){setAviso(erros.senha_curta);return}
    setBusy(true);setAviso('')
    try{
      const {data,error}=await supabase.functions.invoke('criar-usuario',{body:{oficina_id:officeId,nome,email,senha:form.senha,perfil:form.perfil}})
      if(error)throw error
      if(data?.erro){setAviso(msgErro(data.erro,data.detalhe));return}
      if(!data?.ok){setAviso('Resposta inesperada do servidor: '+JSON.stringify(data));return}
      setForm(vazio)
      setAviso(`Usuário criado. Entregue a ${nome} o e-mail ${email} e a senha provisória.`)
      await carregar()
    }catch(err){setAviso(msgErro(err))}
    finally{setBusy(false)}
  }
  async function rpcAlterar(u,perfil,remover){
    setBusy(true);setAviso('')
    try{
      const {error}=await supabase.rpc('alterar_usuario_oficina',{p_vinculo:u.vinculo_id,p_perfil:perfil,p_remover:remover})
      if(error)throw error
      setAviso(remover?'Acesso removido.':'Nível de acesso atualizado.')
      await carregar()
    }catch(err){setAviso(msgErro(err));await carregar()}
    finally{setBusy(false)}
  }
  function remover(u){
    if(!window.confirm(`Remover o acesso de ${u.nome||u.email} a esta oficina?`))return
    rpcAlterar(u,null,true)
  }
  return <main className="shell app-shell" style={{'--brand':office.cor_primaria||'#F58220'}}>
    <TopBar brandMark={brandMark} titulo={titulo} subtitulo={subtitulo} onBack={onBack}/>
    <div className="orc-title"><div><span className="eyebrow">CONFIGURAÇÕES</span><h1>Usuários</h1></div></div>
    {negado?<section className="card"><p>{erros.sem_permissao}</p></section>:<>
      <section className="card">
        <h2>Adicionar usuário</h2>
        <form className="usr-form" onSubmit={criar}>
          <label>Nome<input value={form.nome} maxLength={80} disabled={busy} onChange={e=>upd('nome',e.target.value)}/></label>
          <label>E-mail<input type="email" autoComplete="off" value={form.email} disabled={busy} onChange={e=>upd('email',e.target.value)}/></label>
          <label>Senha provisória<input type="text" autoComplete="new-password" minLength={8} value={form.senha} disabled={busy} onChange={e=>upd('senha',e.target.value)}/></label>
          <label>Nível de acesso<select value={form.perfil} disabled={busy} onChange={e=>upd('perfil',e.target.value)}>{PERFIS.map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
          <p className="hint usr-desc">{PERFIS.find(p=>p.id===form.perfil)?.d}</p>
          <button type="submit" className="btn-auto" disabled={busy}>{busy?'Aguarde...':'Criar usuário'}</button>
          {aviso&&<p className="notice usr-aviso" role="alert">{aviso}</p>}
        </form>
      </section>
      <section className="card">
        <h2>Equipe ({lista.length})</h2>
        <div className="usr-lista">{lista.map(u=><div key={u.vinculo_id} className="usr-item">
          <div className="usr-info"><strong>{u.nome||'Sem nome'}{u.usuario_id===meuId?' (você)':''}</strong><span>{u.email||'—'}</span></div>
          <select aria-label={`Nível de acesso de ${u.nome||u.email}`} value={u.perfil} disabled={busy} onChange={e=>rpcAlterar(u,e.target.value,false)}>{PERFIS.map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}</select>
          <button type="button" className="btn-danger btn-auto" disabled={busy||u.usuario_id===meuId} onClick={()=>remover(u)}>Remover</button>
        </div>)}</div>
      </section>
    </>}
    <BottomNav perfil={perfil} active="ajustes" onHome={onHome} onVehicles={onVehicles} onOrcamento={onOrcamentos} onSettings={onSettings}/>
  </main>
}

