import FichaTecnica from './FichaTecnica'
import TopBar from './TopBar'
import BottomNav from './BottomNav'
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
const empty={categoria_id:'',placa:'',marca:'',modelo:'',ano_fabricacao:'',ano_modelo:'',cor:'',combustivel:'',quilometragem:'',chassi:'',numero_motor:'',observacoes:''}
const norm=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,7)
const valid=v=>/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(v)
const campos=[['placa','Placa'],['marca','Marca'],['modelo','Modelo'],['ano_fabricacao','Ano de fabricação'],['ano_modelo','Ano modelo'],['cor','Cor'],['combustivel','Combustível'],['quilometragem','Quilometragem'],['chassi','Chassi'],['numero_motor','Número do motor'],['observacoes','Observações']]
export default function Veiculos({perfil,officeId,isAdmin,office,brandMark,titulo,subtitulo,onBack,onHome,onOrcamentos,onSettings}){
  const [categories,setCategories]=useState([]),[form,setForm]=useState(empty),[rows,setRows]=useState([])
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState('Digite a placa no topo e toque em Buscar. Se não encontrar, preencha o cadastro manual.')
  async function load(){
    const [a,b,c]=await Promise.all([
      supabase.from('oficina_categorias').select('categoria_id').eq('oficina_id',officeId),
      supabase.from('categorias_veiculos').select('id,nome').order('ordem'),
      supabase.from('veiculos').select('*').eq('oficina_id',officeId).order('criado_em',{ascending:false}).limit(5)
    ])
    if(a.error||b.error||c.error){setNotice(a.error?.message||b.error?.message||c.error?.message);return}
    const allowed=new Set(a.data.map(x=>x.categoria_id))
    const cats=b.data.filter(x=>allowed.has(x.id));setCategories(cats);setRows(c.data)
    setForm(prev=>({...prev,categoria_id:prev.categoria_id||cats[0]?.id||''}))
  }
  useEffect(()=>{if(officeId)load()},[officeId])
  async function search(valor){
    const placa=norm(valor);if(!valid(placa)){setNotice('Digite uma placa válida: ABC1234 ou ABC1D23.');return}
    setBusy(true);setNotice('Procurando na oficina...')
    const {data,error}=await supabase.from('veiculos').select('*').eq('oficina_id',officeId).eq('placa',placa).maybeSingle()
    if(error)setNotice(error.message)
    else if(data){setForm({...empty,...data});setNotice('Veículo encontrado no cadastro interno.')}
    else {
      setNotice('Não encontrado internamente. Consultando a placa...')
      const {data:remote,error:remoteError}=await supabase.functions.invoke('consultar-placa',{body:{oficina_id:officeId,placa}})
      if(remoteError){setForm({...empty,categoria_id:categories[0]?.id||'',placa});setNotice('Consulta externa indisponível. Cadastre manualmente.')}
      else if(remote?.veiculo){setForm({...empty,...remote.veiculo});setNotice(remote.status==='api'?'Veículo cadastrado automaticamente pela consulta.':'Veículo encontrado no cadastro interno.');await load()}
      else{setForm({...empty,categoria_id:categories[0]?.id||'',placa});setNotice(remote?.status==='limite_diario'?'Limite diário atingido. Cadastro manual disponível.':remote?.status==='ja_consultada'?'Esta placa já foi consultada. Os dados anteriores não estão disponíveis. Use o cadastro manual, sem nova cobrança.':'Sem dados externos suficientes. Cadastro manual disponível.')}
    }
    setBusy(false)
  }
  async function save(e){
    e.preventDefault();if(!isAdmin||busy)return
    const placa=norm(form.placa)
    if(placa&&!valid(placa)){setNotice('Placa inválida.');return}
    if(!categories.some(x=>x.id===form.categoria_id)){setNotice('Selecione uma categoria atendida.');return}
    setBusy(true);setNotice('Salvando...')
    const numeric=k=>form[k]===''||form[k]===null||form[k]===undefined?null:Number(form[k])
    const payload={oficina_id:officeId,categoria_id:form.categoria_id,placa:placa||null,marca:String(form.marca||'').trim(),modelo:String(form.modelo||'').trim(),ano_fabricacao:numeric('ano_fabricacao'),ano_modelo:numeric('ano_modelo'),quilometragem:numeric('quilometragem'),cor:form.cor||null,combustivel:form.combustivel||null,chassi:form.chassi||null,numero_motor:form.numero_motor||null,observacoes:form.observacoes||null,origem:'manual'}
    if(!payload.marca||!payload.modelo){setNotice('Informe marca e modelo.');setBusy(false);return}
    if(form.id)delete payload.origem
    const {error}=form.id?await supabase.from('veiculos').update(payload).eq('id',form.id).eq('oficina_id',officeId):await supabase.from('veiculos').insert(payload)
    if(error)setNotice(error.code==='23505'?'Esta placa já está cadastrada nesta oficina.':error.message)
    else{setNotice('Veículo salvo com sucesso!');setForm({...empty,categoria_id:categories[0]?.id||''});await load()}
    setBusy(false)
  }
  const update=(k,v)=>setForm(p=>({...p,[k]:v}))
  return <main className="shell app-shell" style={{'--brand':office?.cor_primaria||'#F58220'}}>
    <TopBar brandMark={brandMark} titulo={titulo} subtitulo={subtitulo} acao="Buscar" onPlate={search} onBack={onBack}/>
    <div className="orc-title"><div><span className="eyebrow">CADASTRO</span><h1>Veículos</h1></div></div>
    <p className="notice" role="status" aria-live="polite">{busy?'Aguarde...':notice}</p>
    <section className="card"><h2>Dados do veículo</h2><form onSubmit={save}><div className="formgrid">
      <label>Categoria<select required disabled={!isAdmin||busy} value={form.categoria_id} onChange={e=>update('categoria_id',e.target.value)}><option value="">Selecione</option>{categories.map(x=><option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
      {campos.map(([k,label])=><label key={k}>{label}<input disabled={!isAdmin||busy} required={['marca','modelo'].includes(k)} type={['ano_fabricacao','ano_modelo','quilometragem'].includes(k)?'number':'text'} min={k==='quilometragem'?0:undefined} value={form[k]??''} onChange={e=>update(k,k==='placa'?norm(e.target.value):e.target.value)}/></label>)}
    </div>{isAdmin&&<button className="btn-auto" disabled={busy||!categories.length}>Salvar veículo</button>}</form></section>
    {form.dados_api&&<section className="card">
      <h2>Dados técnicos armazenados</h2>
      <p>Informações preservadas da consulta original. Valores FIPE podem estar desatualizados.</p>
      <div className="formgrid">
        <div><strong>Versão</strong><p>{form.dados_api.vehicle_info?.version||'Não informada'}</p></div>
        <div><strong>Tipo</strong><p>{form.dados_api.vehicle_info?.vehicle_type||'Não informado'}</p></div>
        <div><strong>Cilindrada</strong><p>{form.dados_api.vehicle_info?.engine_cc??'Não informada'}</p></div>
        <div><strong>Município / UF</strong><p>{form.dados_api.vehicle_info?.city||''} {form.dados_api.vehicle_info?.state||''}</p></div>
        <div><strong>FIPE</strong><p>{form.dados_api.fipe?.price!=null?Number(form.dados_api.fipe.price).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'Indisponível'}</p></div>
        <div><strong>Referência FIPE</strong><p>{form.dados_api.fipe?.price_month||'Indisponível'}</p></div>
      </div>
      <FichaTecnica dados={form.dados_api}/>
    </section>}
    <section className="card"><h2>Últimos 5 veículos</h2><div className="vehicle-list">{rows.length?rows.map(v=><button type="button" className="vehicle-item" key={v.id} onClick={()=>{setForm({...empty,...v});setNotice('Registro carregado para edição.');window.scrollTo({top:0,behavior:'smooth'})}}>{v.placa||'Sem placa'} · {v.marca} {v.modelo}</button>):<p>Nenhum veículo cadastrado.</p>}</div></section>
    <BottomNav perfil={perfil} active="veiculos" onHome={onHome} onVehicles={()=>window.scrollTo({top:0,behavior:'smooth'})} onOrcamento={onOrcamentos} onSettings={onSettings}/>
  </main>
}

