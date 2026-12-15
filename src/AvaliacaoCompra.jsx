import { useState } from 'react'
import { supabase } from './supabase'
import TopBar from './TopBar'
import BottomNav from './BottomNav'
import PlacaVisual from './PlacaVisual'
import FichaTecnica from './FichaTecnica'
import GraficoFipe from './GraficoFipe'
import { brl } from './placa'
import { analisarFipe, mesLabel, pct } from './avaliacao'

const msg={limite_diario:'Limite diário de consultas atingido.',ja_consultada:'Esta placa já foi consultada antes sem dados guardados; não haverá nova cobrança.',sem_dados:'A consulta não retornou dados para esta placa.',negado:'Seu perfil não pode fazer consultas externas.',categoria_indefinida:'O tipo deste veículo não está habilitado na oficina.'}

export default function AvaliacaoCompra({perfil,officeId,office,brandMark,titulo,subtitulo,onBack,onVehicles,onOrcamentos,onSettings}){
  const [v,setV]=useState(null)
  const [busy,setBusy]=useState(false)
  const [aviso,setAviso]=useState('Digite no topo a placa da moto que você pretende comprar.')
  const [margem,setMargem]=useState('10')
  async function local(placa){
    const {data,error}=await supabase.from('veiculos').select('*').eq('oficina_id',officeId).eq('placa',placa).maybeSingle()
    if(error)throw error
    return data
  }
  async function avaliar(placa){
    setBusy(true);setV(null);setAviso('Procurando a placa no banco do Oficinas...')
    try{
      let reg=await local(placa)
      if(reg&&!reg.dados_api){setAviso('Esta moto foi cadastrada manualmente, sem dados da consulta. Não há FIPE para avaliar.');return}
      if(!reg){
        if(!window.confirm('Esta placa ainda não tem dados no Oficinas. Fazer a consulta externa? (pode ser cobrada)')){setAviso('Consulta cancelada.');return}
        setAviso('Consultando a placa...')
        const {data:r,error}=await supabase.functions.invoke('consultar-placa',{body:{oficina_id:officeId,placa}})
        if(error)throw error
        reg=await local(placa)
        if(!reg?.dados_api){setAviso(msg[r?.status]||'A consulta não trouxe dados para avaliação.');return}
      }
      setV(reg);setAviso('')
    }catch(err){setAviso(err?.message||'Erro na avaliação.')}
    finally{setBusy(false)}
  }
  const a=v?analisarFipe(v.dados_api?.fipe,margem):null
  const tendencia=a?(a.media>0.005?'sobe':a.media<-0.005?'desce':'estavel'):null
  return <main className="shell app-shell" style={{'--brand':office.cor_primaria||'#F58220'}}>
    <TopBar brandMark={brandMark} titulo={titulo} subtitulo={subtitulo} acao="Avaliar" onPlate={avaliar} onBack={onBack}/>
    <div className="orc-title"><div><span className="eyebrow">AVALIAÇÃO DE COMPRA</span><h1>{v?[v.marca,v.modelo].filter(Boolean).join(' '):'Quanto pagar pela moto?'}</h1></div>{v?.placa&&<PlacaVisual placa={v.placa}/>}</div>
    {(busy||aviso)&&<p className="notice" role="status" aria-live="polite">{busy?(aviso||'Aguarde...'):aviso}</p>}
    {v&&!a&&<section className="card"><p>A consulta não trouxe preço FIPE para esta moto.</p></section>}
    {a&&<>
      <section className="card fipe-hero">
        <div>
          <span className="eyebrow">FIPE ATUAL · {mesLabel(v.dados_api.fipe.price_month)}</span>
          <div className="fipe-preco">{brl(a.atual)}</div>
          <small>{v.dados_api.fipe.name} · ano modelo {v.dados_api.fipe.model_year} · código {v.dados_api.fipe.code}</small>
          {v.dados_api.fipe.level==='probable'&&<p className="hint">Correspondência FIPE provável: confirme a versão da moto.</p>}
        </div>
        <div className={'tendencia t-'+tendencia}>
          <strong>{tendencia==='sobe'?'▲ Valorização':tendencia==='desce'?'▼ Depreciação':'■ Estável'}</strong>
          <span>Média de {pct(a.media)} ao ano ({a.anosMedia} anos)</span>
          {a.var12!=null&&<span>Últimos 12 meses: <b className={a.var12>=0?'sobe':'desce'}>{pct(a.var12)}</b> ({mesLabel(a.ant.mes)} → {mesLabel(a.ult.mes)})</span>}
        </div>
      </section>
      <section className="sugestoes">
        <div className="card sug sug-max"><span>Preço máximo a pagar</span><strong>{brl(a.precoMax)}</strong><small>{a.media<0?'FIPE menos a depreciação média anual':'Não pagar acima da FIPE atual'}</small></div>
        <div className="card sug sug-ok"><span>Melhor preço (meta)</span><strong>{brl(a.melhor)}</strong><small>Preço máximo menos {a.margem}% de margem</small></div>
        <div className="card sug"><span>Projeção em 12 meses</span><strong>{brl(a.projecao)}</strong><small>Se a tendência média continuar</small></div>
      </section>
      <section className="card">
        <label className="margem">Margem de negociação (%)<input type="number" min="0" max="50" step="1" inputMode="numeric" value={margem} onChange={e=>setMargem(e.target.value)}/></label>
        <p className="hint">Use a margem para cobrir revisão, documentação e revenda. A FIPE é referência de mercado; confira o estado da moto antes de fechar negócio.</p>
      </section>
      {a.hist.length>1&&<section className="card"><h2>Histórico FIPE</h2><p className="hint">A consulta traz um valor por ano (referência de dezembro).</p><GraficoFipe hist={a.hist}/></section>}
    </>}
    {v?.dados_api&&<section className="card"><h2>Todos os dados da consulta</h2><FichaTecnica dados={v.dados_api} semBateria/></section>}
    <BottomNav perfil={perfil} active="" onHome={onBack} onVehicles={onVehicles} onOrcamento={onOrcamentos} onSettings={onSettings}/>
  </main>
}

