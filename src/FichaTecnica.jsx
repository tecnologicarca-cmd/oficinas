import { brl } from './placa'
import { analisarFipe, mesLabel, pct } from './avaliacao'
import GraficoFipe from './GraficoFipe'

const rotulos={ah:'Capacidade',cca:'Partida a frio (CCA)',code:'Código',maker:'Fabricante',technology:'Tecnologia',width_mm:'Largura',height_mm:'Altura',length_mm:'Comprimento',weight_kg:'Peso',polarity:'Polaridade',start_stop:'Start-stop',alt_code:'Código alternativo',level:'Compatibilidade',brand:'Marca',model:'Modelo',name:'Modelo',version:'Versão',vehicle_type:'Tipo',engine_cc:'Cilindrada (cc)',city:'Município',state:'UF',color:'Cor',fuel:'Combustível',fuel_type:'Combustível',year:'Ano',model_year:'Ano modelo',manufacture_year:'Ano fabricação',year_manufacture:'Ano fabricação',year_model:'Ano modelo',chassis:'Chassi',engine:'Motor',plate:'Placa',trim:'Acabamento',zero_km:'Zero km',price:'Preço',price_month:'Referência',seats:'Lugares',power_hp:'Potência (cv)',doors:'Portas',category:'Categoria',segment:'Segmento',origin:'Procedência',type:'Tipo'}
const nivel={exact:'Exata',probable:'Provável'}
const rotulo=k=>rotulos[k]||k.replace(/_/g,' ')
function valor(k,v){
  if(v===null||v===undefined||v==='')return '—'
  if(typeof v==='boolean')return v?'Sim':'Não'
  if(k==='level')return nivel[v]||v
  if(k==='price')return brl(v)
  if(k==='price_month')return mesLabel(v)
  if(['maker','technology'].includes(k))return String(v).toUpperCase()
  return String(v)
}
function Lista({obj,ignorar=[]}){
  const pares=Object.entries(obj||{}).filter(([k,v])=>!ignorar.includes(k)&&v!==null&&v!==''&&typeof v!=='object')
  if(!pares.length)return <p className="hint">Sem informações.</p>
  return <dl className="ficha-dl">{pares.map(([k,v])=><div key={k}><dt>{rotulo(k)}</dt><dd>{valor(k,v)}</dd></div>)}</dl>
}
function Generico({obj}){
  const subs=Object.entries(obj||{}).filter(([,v])=>v&&typeof v==='object'&&!Array.isArray(v))
  return <><Lista obj={obj}/>{subs.map(([k,v])=><div key={k} className="ficha-sub"><h4>{rotulo(k)}</h4><Lista obj={v}/></div>)}</>
}
function Bateria({b}){
  const dim=[b.length_mm,b.width_mm,b.height_mm].every(n=>n!=null)?`${b.length_mm} × ${b.width_mm} × ${b.height_mm} mm`:null
  const itens=[['Capacidade',b.ah!=null?`${b.ah} Ah`:null],['Partida a frio',b.cca!=null?`${b.cca} CCA`:null],['Tecnologia',b.technology?String(b.technology).toUpperCase():null],['Dimensões (C × L × A)',dim],['Peso',b.weight_kg!=null?`${String(b.weight_kg).replace('.',',')} kg`:null],['Polaridade',b.polarity],['Código alternativo',b.alt_code],['Start-stop',b.start_stop==null?null:b.start_stop?'Sim':'Não']].filter(([,v])=>v!=null&&v!=='')
  return <div className="bateria">
    <div className="bateria-top"><strong>{b.maker?String(b.maker).toUpperCase():'Fabricante não informado'} {b.code||''}</strong>{b.level&&<span className={'st '+(b.level==='exact'?'st-pronto':'st-aguardando_autorizacao')}>Compatibilidade {nivel[b.level]?.toLowerCase()||b.level}</span>}</div>
    <dl className="ficha-dl">{itens.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
  </div>
}
export default function FichaTecnica({dados,semBateria=false}){
  if(!dados)return null
  const f=dados.fipe,a=analisarFipe(f)
  const baterias=semBateria?[]:(dados.battery?.options||[])
  return <div className="ficha">
    {dados.vehicle_info&&<details open><summary>Dados do veículo</summary><Generico obj={dados.vehicle_info}/></details>}
    {dados.plate&&typeof dados.plate==='object'&&<details><summary>Dados da placa</summary><Generico obj={dados.plate}/></details>}
    {f&&<details><summary>FIPE e histórico de preços</summary>
      <Lista obj={f} ignorar={['specs','alternatives','price_history']}/>
      {f.level==='probable'&&<p className="hint">Correspondência FIPE provável: confirme a versão da moto.</p>}
      {a&&a.hist.length>1&&<><GraficoFipe hist={a.hist}/>
        <div className="fipe-hist">{a.hist.map((h,i)=>{const p=i?a.hist[i-1].preco:null;const v=p?(h.preco-p)/p:null;return <div key={h.mes}><span>{mesLabel(h.mes)}</span><strong>{brl(h.preco)}</strong>{v!=null&&<small className={v>=0?'sobe':'desce'}>{pct(v)}</small>}</div>})}</div></>}
      {f.alternatives?.length>0&&<div className="ficha-sub"><h4>Outras versões possíveis</h4><div className="fipe-hist">{f.alternatives.map(x=><div key={x.code||x.name}><span>{x.name} ({x.model_year})</span><strong>{brl(x.price)}</strong><small>FIPE {x.code}</small></div>)}</div></div>}
    </details>}
    {baterias.length>0&&<details><summary>Baterias compatíveis ({baterias.length})</summary>{baterias.map((b,i)=><Bateria key={b.code||i} b={b}/>)}</details>}
  </div>
}
