import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import PlacaVisual from './PlacaVisual'
import { brl, statusOrcamento, statusAbertos, ehOS } from './placa'

const cartoes=[
  ['aguardando_autorizacao','Aguardando autorização'],
  ['em_servico','Em serviço'],
  ['aguardando_pecas','Aguardando peças'],
  ['pronto','Pronto'],
  ['aguardando_retirada','Aguardando retirada']
]

export default function PainelDia({officeId,titulo,onAbrir}){
  const [lista,setLista]=useState([])
  const [filtro,setFiltro]=useState('')
  const [aviso,setAviso]=useState('Carregando...')
  useEffect(()=>{
    let ativo=true
    ;(async()=>{
      const inicio=new Date();inicio.setHours(0,0,0,0)
      const {data,error}=await supabase.from('orcamentos')
        .select('id,numero,numero_os,placa,marca,modelo,cliente_nome,total,status,criado_em')
        .eq('oficina_id',officeId)
        .or(`criado_em.gte.${inicio.toISOString()},status.in.(${statusAbertos.join(',')})`)
        .order('criado_em',{ascending:false}).limit(100)
      if(!ativo)return
      if(error){setAviso(/numero_os|status|orcamentos/i.test(error.message||'')?'Execute a migração 202612140011 no Supabase para ativar a situação das OS.':error.message);return}
      setLista(data||[]);setAviso('')
    })()
    return()=>{ativo=false}
  },[officeId])
  const conta=s=>lista.filter(o=>o.status===s).length
  const visiveis=filtro?lista.filter(o=>o.status===filtro):lista
  return <section className="card painel-dia">
    <div className="section-head"><h2>{titulo}</h2>{filtro&&<button type="button" className="link-btn" onClick={()=>setFiltro('')}>Mostrar todos</button>}</div>
    <div className="status-cards" role="group" aria-label="Filtrar por situação">
      {cartoes.map(([k,l])=><button key={k} type="button" className={'status-card sc-'+k+(filtro===k?' ativo':'')} aria-pressed={filtro===k} onClick={()=>setFiltro(f=>f===k?'':k)}><strong>{conta(k)}</strong><span>{l}</span></button>)}
    </div>
    {aviso?<p className="notice" role="status">{aviso}</p>:visiveis.length?<ul className="orc-list">{visiveis.map(o=><li key={o.id}><button type="button" onClick={()=>onAbrir(o.id)}>
      <PlacaVisual placa={o.placa} pequena/>
      <span className="orc-info"><strong>{[o.marca,o.modelo].filter(Boolean).join(' ')||'Moto não informada'}</strong><small>{ehOS(o.status)&&o.numero_os?`OS #${o.numero_os}`:`Orç. #${o.numero}`} · {o.cliente_nome||'Cliente não informado'}</small></span>
      <span className="orc-side"><strong>{brl(o.total)}</strong><small className={'st st-'+o.status}>{statusOrcamento[o.status]||o.status}</small></span>
    </button></li>)}</ul>:<p className="hint">{filtro?'Nenhum item nesta situação.':'Nenhum orçamento hoje. Digite uma placa no topo para começar.'}</p>}
  </section>
}
