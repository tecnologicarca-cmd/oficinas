import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import TopBar from './TopBar'
import BottomNav from './BottomNav'
import { Icone } from './HomeHub'

const ORC=['rascunho','aguardando_autorizacao']
const OS=['em_servico','aguardando_pecas','pronto','aguardando_retirada']

export default function OrcamentosMenu({perfil,officeId,office,brandMark,titulo,subtitulo,onBack,onPlate,onModo,onVehicles,onSettings}){
  const [n,setN]=useState({orcamentos:null,os:null})
  useEffect(()=>{
    let ativo=true
    ;(async()=>{
      const [a,b]=await Promise.all([
        supabase.from('orcamentos').select('id',{count:'exact',head:true}).eq('oficina_id',officeId).in('status',ORC),
        supabase.from('orcamentos').select('id',{count:'exact',head:true}).eq('oficina_id',officeId).in('status',OS)])
      if(ativo)setN({orcamentos:a.error?null:(a.count??0),os:b.error?null:(b.count??0)})
    })()
    return()=>{ativo=false}
  },[officeId])
  const txt=v=>v==null?'—':`${v} em aberto`
  return <main className="shell app-shell" style={{'--brand':office.cor_primaria||'#F58220'}}>
    <TopBar brandMark={brandMark} titulo={titulo} subtitulo={subtitulo} onPlate={onPlate} onBack={onBack}/>
    <div className="orc-title"><div><span className="eyebrow">ORÇAMENTOS E ORDENS DE SERVIÇO</span><h1>O que você quer abrir?</h1></div></div>
    <section className="hub-grid config-grid" aria-label="Orçamentos e ordens de serviço">
      <button type="button" className="card hub-card" onClick={()=>onModo('orcamentos')}><Icone k="orc"/><strong>Orçamentos</strong><span className="hub-sub">{txt(n.orcamentos)} · aguardando autorização do cliente</span></button>
      <button type="button" className="card hub-card" onClick={()=>onModo('os')}><Icone k="ofi"/><strong>Ordens de serviço</strong><span className="hub-sub">{txt(n.os)} · orçamentos já autorizados</span></button>
    </section>
    <BottomNav perfil={perfil} active="orcamento" onHome={onBack} onVehicles={onVehicles} onOrcamento={()=>window.scrollTo({top:0,behavior:'smooth'})} onSettings={onSettings}/>
  </main>
}
