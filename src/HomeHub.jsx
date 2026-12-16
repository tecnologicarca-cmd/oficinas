import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import TopBar from './TopBar'
import BottomNav from './BottomNav'
import PainelDia from './PainelDia'
import { statusAbertos } from './placa'

export const ic={
  orc:<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"/>,
  vei:<><circle cx="6" cy="16" r="3"/><circle cx="18" cy="16" r="3"/><path d="M6 16l4-7h4l4 7M13 9l-1-3h3"/></>,
  cfg:<><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></>,
  ofi:<path d="M14 6a4 4 0 0 0-5 5l-6 6 3 3 6-6a4 4 0 0 0 5-5l-2 2-3-3z"/>,
  loja:<path d="M4 9h16l-1 11H5zM8 9V7a4 4 0 0 1 8 0v2"/>,
  fin:<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>,
  aval:<><circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M11 7.5v7M13 9h-3a1.5 1.5 0 0 0 0 3h2a1.5 1.5 0 0 1 0 3H9"/></>,
  usr:<><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M17 8v6M14 11h6"/></>,
  sair:<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>
}
export const Icone=({k})=><span className={'hub-icon ic-'+k} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ic[k]}</svg></span>

export default function HomeHub({officeId,office,brandMark,titulo,subtitulo,onPlate,onOrcamentos,onAbrirOrcamento,onVehicles,onSettings,onAvaliacao,onSignOut,perfil='admin'}){
  const [abertos,setAbertos]=useState(null)
  const [veiculos,setVeiculos]=useState(null)
  useEffect(()=>{
    let ativo=true
    ;(async()=>{
      const [a,v]=await Promise.all([
        supabase.from('orcamentos').select('id',{count:'exact',head:true}).eq('oficina_id',officeId).in('status',statusAbertos),
        supabase.from('veiculos').select('id',{count:'exact',head:true}).eq('oficina_id',officeId)
      ])
      if(!ativo)return
      if(!a.error)setAbertos(a.count??0)
      if(!v.error)setVeiculos(v.count??0)
    })()
    return()=>{ativo=false}
  },[officeId])
  const tiles=[
    {k:'orc',t:'Orçamentos e OS',d:abertos==null?'—':`${abertos} em aberto`,fn:onOrcamentos},
    {k:'vei',t:'Veículos',d:veiculos==null?'—':`${veiculos} cadastrados`,fn:onVehicles},
    {k:'aval',t:'Avaliação de compra',d:'FIPE, histórico e preço sugerido',fn:onAvaliacao},
    {k:'loja',t:'Loja e PDV',d:'Em breve',off:true},
    {k:'fin',t:'Financeiro',d:'Em breve',off:true},
    {k:'cfg',t:'Configurações',d:'Minha loja e usuários',fn:onSettings}
  ]
  return <main className="shell app-shell" style={{'--brand':office.cor_primaria||'#F58220'}}>
    <TopBar brandMark={brandMark} titulo={titulo} subtitulo={subtitulo} onPlate={onPlate}/>
    <section className="hub-grid" aria-label="Módulos">
      {tiles.filter(x => { const acesso = {admin:['orc','vei','aval','loja','fin','cfg'],gerente:['orc','vei','aval','loja','fin'],caixa:['orc','vei','aval','loja'],mecanico:['orc','vei','aval']}; return (acesso[perfil] || []).includes(x.k) }).map(x=><button key={x.k} type="button" className="card hub-card" disabled={x.off} onClick={x.fn}><Icone k={x.k}/><strong>{x.t}</strong><span className="hub-sub">{x.d}</span></button>)}
    </section>
    <PainelDia officeId={officeId} titulo="Hoje na oficina" onAbrir={onAbrirOrcamento}/>
    {perfil!=='admin'&&onSignOut&&<button type="button" className="btn-danger btn-auto btn-sair" onClick={onSignOut}>Sair</button>}
    <BottomNav perfil={perfil} active="inicio" onHome={()=>window.scrollTo({top:0,behavior:'smooth'})} onVehicles={onVehicles} onOrcamento={onOrcamentos} onSettings={onSettings}/>
  </main>
}
