import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import PlacaVisual from './PlacaVisual'
import { brl, statusOrcamento, statusAbertos, ehOS } from './placa'

const GRUPOS={
  tudo:{status:null,cartoes:[['aguardando_autorizacao','Aguardando autorização'],['em_servico','Em serviço'],['aguardando_pecas','Aguardando peças'],['pronto','Serviço realizado'],['aguardando_retirada','Aguardando retirada']],vazio:'Nenhum orçamento ou OS hoje.'},
  orcamentos:{status:['rascunho','aguardando_autorizacao','recusado'],cartoes:[['rascunho','Em elaboração'],['aguardando_autorizacao','Aguardando autorização'],['recusado','Recusados']],vazio:'Nenhum orçamento em aberto.'},
  os:{status:['em_servico','aguardando_pecas','pronto','aguardando_retirada','entregue'],cartoes:[['em_servico','Em serviço'],['aguardando_pecas','Aguardando peças'],['pronto','Serviço realizado'],['aguardando_retirada','Aguardando retirada']],vazio:'Nenhuma ordem de serviço em andamento.'}
}
const ACOES_ORC={aguardando_autorizacao:[['em_servico','✓ Cliente aceitou','acao-ok'],['recusado','✕ Cliente recusou','acao-nao']]}
const ACOES_OS={em_servico:[['aguardando_pecas','📦 Aguardando peças','acao-neutra'],['pronto','✓ Serviço realizado','acao-ok']],aguardando_pecas:[['em_servico','🔧 Peças chegaram','acao-neutra'],['pronto','✓ Serviço realizado','acao-ok']],pronto:[['aguardando_retirada','📲 Cliente avisado / retirada','acao-aviso']],aguardando_retirada:[['entregue','✓ Entregue','acao-ok']]}

export default function PainelDia({modo='tudo',perfil,officeId,titulo,onAbrir,onAbrirOS}){
  const grupo=GRUPOS[modo]||GRUPOS.tudo
  const [lista,setLista]=useState([]),[filtro,setFiltro]=useState(''),[aviso,setAviso]=useState('Carregando...'),[acaoId,setAcaoId]=useState(null),[versao,setVersao]=useState(0)
  const carregar=useCallback(async()=>{
    setAviso('Carregando...');const inicio=new Date();inicio.setHours(0,0,0,0)
    let q=supabase.from('orcamentos').select('id,numero,numero_os,placa,marca,modelo,cliente_nome,total,status,criado_em').eq('oficina_id',officeId).or(`criado_em.gte.${inicio.toISOString()},status.in.(${statusAbertos.join(',')})`)
    if(grupo.status)q=q.in('status',grupo.status)
    const {data,error}=await q.order('criado_em',{ascending:false}).limit(100)
    if(error){setAviso(error.message);return}setLista(data||[]);setAviso('')
  },[officeId,modo,versao])
  useEffect(()=>{carregar()},[carregar])
  async function mudar(e,o,status){
    e.preventDefault();e.stopPropagation()
    const pergunta={em_servico:'Confirma que o cliente aceitou e deseja abrir a OS?',recusado:'Confirma que o cliente recusou?',aguardando_pecas:'Confirma que está aguardando peças?',pronto:'Confirma que o serviço foi realizado?',aguardando_retirada:'Confirma que o cliente foi avisado para pagamento e retirada?',entregue:'Confirma a entrega ao cliente?'}[status]
    if(!window.confirm(pergunta||'Confirma esta alteração?'))return
    setAcaoId(o.id);setAviso('Atualizando situação...')
    const {data,error}=await supabase.rpc('alterar_status_orcamento',{p_id:o.id,p_status:status});setAcaoId(null)
    if(error){setAviso(error.message);return}
    if(status==='em_servico'&&modo==='orcamentos'){setAviso(data?.numero_os?`OS #${data.numero_os} aberta.`:'Orçamento convertido em OS.');setTimeout(()=>onAbrirOS&&onAbrirOS(),250);return}
    setAviso(status==='pronto'?'Serviço realizado. O Caixa já pode avisar o cliente para pagamento e retirada.':`Situação: ${statusOrcamento[data?.status||status]||status}.`);setVersao(v=>v+1)
  }
  function acoes(o){let a=modo==='orcamentos'?(ACOES_ORC[o.status]||[]):modo==='os'?(ACOES_OS[o.status]||[]):[];return perfil==='mecanico'?a.filter(([s])=>!['aguardando_retirada','entregue'].includes(s)):a}
  const conta=s=>lista.filter(o=>o.status===s).length,visiveis=filtro?lista.filter(o=>o.status===filtro):lista
  return <section className="card painel-dia">
    <div className="section-head"><h2>{titulo}</h2>{filtro&&<button type="button" className="link-btn" onClick={()=>setFiltro('')}>Mostrar todos</button>}</div>
    <div className="status-cards" role="group" aria-label="Filtrar por situação">{grupo.cartoes.map(([k,l])=><button key={k} type="button" className={'status-card sc-'+k+(filtro===k?' ativo':'')} onClick={()=>setFiltro(f=>f===k?'':k)}><strong>{conta(k)}</strong><span>{l}</span></button>)}</div>
    {aviso&&<p className="notice" role="status">{aviso}</p>}
    {!aviso&&visiveis.length>0&&<ul className="orc-list orc-list-acoes">{visiveis.map(o=><li key={o.id} className="orc-list-item">
      <button type="button" className="orc-list-conteudo" onClick={()=>onAbrir(o.id)}><PlacaVisual placa={o.placa} pequena/><span className="orc-info"><strong>{[o.marca,o.modelo].filter(Boolean).join(' ')||'Moto não informada'}</strong><small>{ehOS(o.status)&&o.numero_os?`OS #${o.numero_os}`:`Orç. #${o.numero}`} · {o.cliente_nome||'Cliente não informado'}</small></span><span className="orc-side"><strong>{brl(o.total)}</strong><small className={'st st-'+o.status}>{statusOrcamento[o.status]||o.status}</small></span></button>
      {acoes(o).length>0&&<div className="acoes-rapidas">{acoes(o).map(([s,l,c])=><button key={s} type="button" className={'acao-rapida '+c} disabled={acaoId===o.id} onClick={e=>mudar(e,o,s)}>{acaoId===o.id?'Atualizando...':l}</button>)}</div>}
    </li>)}</ul>}
    {!aviso&&visiveis.length===0&&<p className="hint">{filtro?'Nenhum item nesta situação.':grupo.vazio}</p>}
  </section>
}
