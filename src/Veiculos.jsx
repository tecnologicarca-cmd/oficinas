import { useEffect, useState } from 'react'
import { supabase } from './supabase'
const empty={categoria_id:'',placa:'',marca:'',modelo:'',ano_fabricacao:'',ano_modelo:'',cor:'',combustivel:'',quilometragem:'',chassi:'',numero_motor:'',observacoes:''}
const norm=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,7)
const valid=v=>/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(v)
export default function Veiculos({officeId,isAdmin,onBack}){
 const [categories,setCategories]=useState([]),[form,setForm]=useState(empty),[rows,setRows]=useState([])
 const [query,setQuery]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 async function load(){
  const [a,b,c]=await Promise.all([
   supabase.from('oficina_categorias').select('categoria_id').eq('oficina_id',officeId),
   supabase.from('categorias_veiculos').select('id,nome').order('ordem'),
   supabase.from('veiculos').select('*').eq('oficina_id',officeId).order('criado_em',{ascending:false}).limit(50)
  ])
  if(a.error||b.error||c.error){setNotice(a.error?.message||b.error?.message||c.error?.message);return}
  const allowed=new Set(a.data.map(x=>x.categoria_id))
  const cats=b.data.filter(x=>allowed.has(x.id));setCategories(cats);setRows(c.data)
  setForm(prev=>({...prev,categoria_id:prev.categoria_id||cats[0]?.id||''}))
 }
 useEffect(()=>{if(officeId)load()},[officeId])
 async function search(){
  const placa=norm(query);if(!valid(placa)){setNotice('Digite uma placa valida: ABC1234 ou ABC1D23.');return}
  setBusy(true);setNotice('Procurando na oficina...')
  const {data,error}=await supabase.from('veiculos').select('*').eq('oficina_id',officeId).eq('placa',placa).maybeSingle()
  if(error)setNotice(error.message)
  else if(data){setForm({...empty,...data});setNotice('Veiculo encontrado no cadastro interno.')}
  else {
   setNotice('Nao encontrado internamente. Consultando Simples API...')
   const {data:remote,error:remoteError}=await supabase.functions.invoke('consultar-placa',{body:{oficina_id:officeId,placa}})
   if(remoteError){setForm({...empty,categoria_id:categories[0]?.id||'',placa});setNotice('Consulta externa indisponivel. Cadastre manualmente.')}
   else if(remote?.veiculo){setForm({...empty,...remote.veiculo});setNotice(remote.status==='api'?'Veiculo cadastrado automaticamente pela API.':'Veiculo encontrado no cadastro interno.') ;await load()}
   else{setForm({...empty,categoria_id:categories[0]?.id||'',placa});setNotice(remote?.status==='limite_diario'?'Limite diario atingido. Cadastro manual disponivel.':remote?.status === 'ja_consultada'
  ? 'Esta placa ja foi consultada. Os dados anteriores nao estao disponiveis. Utilize o cadastro manual, sem nova cobranca.'
  : 'Sem dados externos suficientes. Cadastro manual disponivel.')}
  }
  setBusy(false)
 }
 async function save(e){
  e.preventDefault();if(!isAdmin||busy)return
  const placa=norm(form.placa)
  if(placa&&!valid(placa)){setNotice('Placa invalida.');return}
  if(!categories.some(x=>x.id===form.categoria_id)){setNotice('Selecione uma categoria atendida.');return}
  setBusy(true);setNotice('Salvando...')
  const numeric=k=>form[k]===''||form[k]===null?null:Number(form[k])
  const payload={oficina_id:officeId,categoria_id:form.categoria_id,placa:placa||null,marca:form.marca.trim(),modelo:form.modelo.trim(),ano_fabricacao:numeric('ano_fabricacao'),ano_modelo:numeric('ano_modelo'),quilometragem:numeric('quilometragem'),cor:form.cor||null,combustivel:form.combustivel||null,chassi:form.chassi||null,numero_motor:form.numero_motor||null,observacoes:form.observacoes||null,origem:'manual'}
  if(!payload.marca||!payload.modelo){setNotice('Informe marca e modelo.');setBusy(false);return}
  const {error}=form.id?await supabase.from('veiculos').update(payload).eq('id',form.id).eq('oficina_id',officeId):await supabase.from('veiculos').insert(payload)
  if(error)setNotice(error.code==='23505'?'Esta placa ja esta cadastrada nesta oficina.':error.message)
  else{setNotice('Veiculo salvo com sucesso!');setForm({...empty,categoria_id:categories[0]?.id||''});await load()}
  setBusy(false)
 }
 const update=(k,v)=>setForm(p=>({...p,[k]:v}))
 return <main className="shell"><header className="top"><div className="brand"><span className="mark">O</span><div><strong>OFICINAS</strong><small>Cadastro de veiculos</small></div></div><button type="button" className="secondary" onClick={onBack}>Voltar ao inicio</button></header><section className="card" style={{marginTop:22}}><h1>Veiculos</h1><p>Pesquise primeiro no cadastro da oficina. Se nao encontrar, preencha o cadastro manual.</p><div className="vehicle-search"><input aria-label="Pesquisar placa" placeholder="Placa: ABC1D23" maxLength={7} value={query} onChange={e=>setQuery(norm(e.target.value))}/><button type="button" disabled={busy} onClick={search}>Buscar placa</button></div><p role="status">{notice}</p></section><section className="card" style={{marginTop:18}}><h2>Dados do veiculo</h2><form onSubmit={save}><div className="formgrid"><label>Categoria<select required disabled={!isAdmin||busy} value={form.categoria_id} onChange={e=>update('categoria_id',e.target.value)}><option value="">Selecione</option>{categories.map(x=><option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>{[['placa','Placa'],['marca','Marca'],['modelo','Modelo'],['ano_fabricacao','Ano de fabricacao'],['ano_modelo','Ano modelo'],['cor','Cor'],['combustivel','Combustivel'],['quilometragem','Quilometragem'],['chassi','Chassi'],['numero_motor','Numero do motor'],['observacoes','Observacoes']].map(([k,label])=><label key={k}>{label}<input disabled={!isAdmin||busy} required={['marca','modelo'].includes(k)} type={['ano_fabricacao','ano_modelo','quilometragem'].includes(k)?'number':'text'} min={k==='quilometragem'?0:undefined} value={form[k]??''} onChange={e=>update(k,k==='placa'?norm(e.target.value):e.target.value)}/></label>)}</div>{isAdmin&&<button disabled={busy||!categories.length}>Salvar veiculo</button>}</form></section>{/* DADOS_TECNICOS_JSON_V1: somente leitura, sem consulta paga */}
{form.dados_api && <section className="card" style={{marginTop:18}}>
 <h2>Dados tecnicos armazenados</h2>
 <p>Informacoes preservadas da consulta original. Valores FIPE podem estar desatualizados.</p>
 <div className="formgrid">
  <div><strong>Versao</strong><p>{form.dados_api.vehicle_info?.version || 'Nao informada'}</p></div>
  <div><strong>Tipo</strong><p>{form.dados_api.vehicle_info?.vehicle_type || 'Nao informado'}</p></div>
  <div><strong>Cilindrada</strong><p>{form.dados_api.vehicle_info?.engine_cc ?? 'Nao informada'}</p></div>
  <div><strong>Municipio / UF</strong><p>{form.dados_api.vehicle_info?.city || ''} {form.dados_api.vehicle_info?.state || ''}</p></div>
  <div><strong>FIPE</strong><p>{form.dados_api.fipe?.price != null ? Number(form.dados_api.fipe.price).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}) : 'Indisponivel'}</p></div>
  <div><strong>Referencia FIPE</strong><p>{form.dados_api.fipe?.price_month || 'Indisponivel'}</p></div>
 </div>
 <details><summary>Ficha tecnica, historico FIPE e baterias</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:12}}>{JSON.stringify({fipe:form.dados_api.fipe ?? null,battery:form.dados_api.battery ?? null},null,2)}</pre></details>
</section>}<section className="card" style={{marginTop:18}}><h2>Ultimos veiculos</h2><div className="vehicle-list">{rows.length?rows.map(v=><button type="button" className="vehicle-item" key={v.id} onClick={()=>{setForm({...empty,...v});setNotice('Registro carregado para edicao.')}}>{v.placa||'Sem placa'} Â· {v.marca} {v.modelo}</button>):<p>Nenhum veiculo cadastrado.</p>}</div></section></main>
}


