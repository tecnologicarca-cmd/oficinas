import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import TopBar from './TopBar'
import BottomNav from './BottomNav'
import PlacaVisual from './PlacaVisual'
import { normPlaca, placaValida, brl, soDigitos, mascaraTelefone, statusOrcamento, ehOS } from './placa'

const motoVazia={veiculo_id:null,categoria_id:'',placa:'',marca:'',modelo:'',ano_fabricacao:'',ano_modelo:''}
const camposMoto=[['placa','Placa'],['marca','Marca'],['modelo','Modelo'],['ano_fabricacao','Ano fabricação'],['ano_modelo','Ano modelo']]
const novoItem=tipo=>({uid:Math.random().toString(36).slice(2),tipo,descricao:'',quantidade:1,valor_unitario:''})
const num=v=>{const n=Number(String(v??'').replace(',','.'));return Number.isFinite(n)?n:0}
const totalItem=i=>Math.round(num(i.quantidade)*num(i.valor_unitario)*100)/100
const ano=v=>v===null||v===undefined?'':String(v)
const msgConsulta={limite_diario:'Limite diário de consultas atingido.',ja_consultada:'Esta placa já foi consultada antes sem dados guardados; não haverá nova cobrança.',sem_dados:'A consulta não retornou dados para esta placa.',negado:'Seu perfil não pode fazer consultas externas de placa.',categoria_indefinida:'O tipo deste veículo não está habilitado na oficina.'}
const acoes={
  rascunho:[['em_servico','Cliente autorizou: abrir OS','btn-ok'],['recusado','Cliente recusou','btn-danger']],
  aguardando_autorizacao:[['em_servico','Cliente autorizou: abrir OS','btn-ok'],['recusado','Cliente recusou','btn-danger']],
  em_servico:[['aguardando_pecas','Aguardando peças',''],['pronto','Serviço pronto','btn-ok']],
  aguardando_pecas:[['em_servico','Peças chegaram: em serviço',''],['pronto','Serviço pronto','btn-ok']],
  pronto:[['aguardando_retirada','Cliente avisado: aguardando retirada',''],['entregue','Entregue ao cliente','btn-ok']],
  aguardando_retirada:[['entregue','Entregue ao cliente','btn-ok']],
  recusado:[['rascunho','Reabrir orçamento','']],
  entregue:[]
}

export default function Orcamento({perfil,officeId,isAdmin,office,brandMark,titulo,subtitulo,inicial,onBack,onConcluido,onHome,onVehicles,onSettings}){
  const [moto,setMoto]=useState(motoVazia)
  const [itens,setItens]=useState([])
  const [obs,setObs]=useState('')
  const [cliente,setCliente]=useState({nome:'',telefone:''})
  const [orc,setOrc]=useState({id:null,numero:null,numero_os:null,status:'rascunho'})
  const [categorias,setCategorias]=useState([])
  const [pronto,setPronto]=useState(false)
  const [busy,setBusy]=useState(false)
  const [aviso,setAviso]=useState('')
  const [sujo,setSujo]=useState(false)
  const [painelEnvio,setPainelEnvio]=useState(false)
  const [catalogo,setCatalogo]=useState([])
  const [envio,setEnvio]=useState({link:'',texto:''})
  const editavel=!['entregue','recusado'].includes(orc.status)&&(perfil!=='mecanico'||orc.status==='rascunho')
  const os=ehOS(orc.status)
  const acoesPerfil=(acoes[orc.status]||[]).filter(([s])=>perfil!=='mecanico'||!['aguardando_retirada','entregue'].includes(s))

  useEffect(()=>{
    let ativo=true
    ;(async()=>{
      const [a,b]=await Promise.all([
        supabase.from('oficina_categorias').select('categoria_id').eq('oficina_id',officeId),
        supabase.from('categorias_veiculos').select('id,nome').order('ordem')
      ])
      if(!ativo)return
      let cats=[]
      if(!a.error&&!b.error){const ok=new Set(a.data.map(x=>x.categoria_id));cats=b.data.filter(x=>ok.has(x.id));setCategorias(cats)}
      if(inicial?.id)await carregar(inicial.id)
      else if(inicial?.placa)await buscar(inicial.placa,cats)
      else{setMoto({...motoVazia,categoria_id:cats[0]?.id||''});setPronto(true)}
    })()
    return()=>{ativo=false}
  },[officeId,inicial?.key])

  useEffect(()=>{supabase.from('catalogo_itens').select('tipo,descricao,valor_unitario').eq('oficina_id',officeId).eq('ativo',true).then(({data})=>setCatalogo(data||[]))},[officeId])

  const totais=useMemo(()=>{let s=0,p=0;for(const i of itens){const t=totalItem(i);if(i.tipo==='servico')s+=t;else p+=t}return {s,p,t:s+p}},[itens])

  async function buscar(valor,cats=categorias){
    const placa=normPlaca(valor)
    if(!placaValida(placa)){setAviso('Placa inválida.');setPronto(true);return}
    setBusy(true);setEnvio({link:'',texto:''});setAviso('Procurando a placa no banco do Oficinas...')
    const base={...motoVazia,placa,categoria_id:cats[0]?.id||''}
    const preencher=v=>setMoto({...base,veiculo_id:v.id||null,categoria_id:v.categoria_id||base.categoria_id,marca:v.marca||'',modelo:v.modelo||'',ano_fabricacao:ano(v.ano_fabricacao),ano_modelo:ano(v.ano_modelo)})
    try{
      const {data,error}=await supabase.from('veiculos').select('id,categoria_id,placa,marca,modelo,ano_fabricacao,ano_modelo').eq('oficina_id',officeId).eq('placa',placa).maybeSingle()
      if(error)throw error
      if(data){preencher(data);setAviso('Moto encontrada no cadastro. Adicione serviços e peças.');return}
      setAviso('Não encontrada no cadastro. Consultando a placa...')
      const {data:r,error:e2}=await supabase.functions.invoke('consultar-placa',{body:{oficina_id:officeId,placa}})
      if(!e2&&r?.veiculo){preencher(r.veiculo);setAviso(r.status==='api'?'Placa consultada e moto cadastrada. Adicione serviços e peças.':'Moto encontrada no cadastro. Adicione serviços e peças.');return}
      setMoto(base)
      setAviso((msgConsulta[r?.status]||'Consulta externa indisponível.')+' Preencha marca, modelo e anos manualmente.')
    }catch(err){
      setMoto(base);setAviso((err?.message||'Erro na busca.')+' Preencha os dados manualmente.')
    }finally{
      setBusy(false);setPronto(true);setSujo(true)
    }
  }

  async function carregar(id){
    setBusy(true);setAviso('Abrindo...')
    const {data,error}=await supabase.from('orcamentos').select('*,orcamento_itens(*)').eq('id',id).eq('oficina_id',officeId).single()
    setBusy(false)
    if(error){setAviso(error.message);return}
    setOrc({id:data.id,numero:data.numero,numero_os:data.numero_os??null,status:data.status})
    setMoto({veiculo_id:data.veiculo_id,categoria_id:'',placa:data.placa||'',marca:data.marca||'',modelo:data.modelo||'',ano_fabricacao:ano(data.ano_fabricacao),ano_modelo:ano(data.ano_modelo)})
    setCliente({nome:data.cliente_nome||'',telefone:mascaraTelefone(data.cliente_telefone)})
    setObs(data.observacoes||'')
    setItens([...(data.orcamento_itens||[])].sort((a,b)=>a.ordem-b.ordem).map(i=>({uid:i.id,tipo:i.tipo,descricao:i.descricao,quantidade:Number(i.quantidade),valor_unitario:Number(i.valor_unitario)})))
    setPronto(true);setSujo(false);setAviso('')
  }

  function podeDescartar(){
    return !(sujo&&itens.some(i=>i.descricao.trim()))||window.confirm('Descartar as alterações não salvas?')
  }

  function novo(placa){
    if(!podeDescartar())return
    setOrc({id:null,numero:null,numero_os:null,status:'rascunho'});setItens([]);setObs('')
    setCliente({nome:'',telefone:''});setPainelEnvio(false);setEnvio({link:'',texto:''});setSujo(false);setAviso('');setPronto(false)
    buscar(placa)
  }

  const mudarMoto=(k,v)=>{setMoto(m=>({...m,[k]:v,...(k==='placa'&&m.veiculo_id?{veiculo_id:null}:{})}));setSujo(true)}
  const adicionar=tipo=>{setItens(l=>[...l,novoItem(tipo)]);setSujo(true)}
  const alterar=(uid,k,v)=>{if(perfil==='mecanico'&&k==='valor_unitario')return;setItens(l=>l.map(i=>{if(i.uid!==uid)return i;const n={...i,[k]:v};if(k==='descricao'){const c=catalogo.find(x=>x.tipo===i.tipo&&String(x.descricao).trim().toLowerCase()===String(v).trim().toLowerCase());if(c)n.valor_unitario=Number(c.valor_unitario);else if(perfil==='mecanico')n.valor_unitario=''}return n}));setSujo(true)}
  const remover=uid=>{setItens(l=>l.filter(i=>i.uid!==uid));setSujo(true)}

  async function salvar(){
    if(!editavel)return orc
    const placa=normPlaca(moto.placa)
    if(placa&&!placaValida(placa)){setAviso('Placa inválida.');return null}
    if(!placa&&!moto.modelo.trim()){setAviso('Informe a placa ou o modelo da moto.');return null}
    for(const k of ['ano_fabricacao','ano_modelo']){const v=moto[k];if(v!==''&&(!/^\d{4}$/.test(v)||+v<1900||+v>2100)){setAviso('Ano inválido. Use 4 dígitos.');return null}}
    const validos=itens.filter(i=>i.descricao.trim())
    if(!validos.length){setAviso('Adicione ao menos um serviço ou peça com descrição.');return null}
    if(validos.some(i=>num(i.quantidade)<=0||num(i.valor_unitario)<0)){setAviso('Quantidade deve ser maior que zero e o valor não pode ser negativo.');return null}
    setBusy(true);setAviso('Salvando...')
    try{
      let veiculoId=moto.veiculo_id
      if(!veiculoId&&placa&&moto.marca.trim()&&moto.modelo.trim()&&moto.categoria_id){
        const reg={oficina_id:officeId,categoria_id:moto.categoria_id,placa,marca:moto.marca.trim(),modelo:moto.modelo.trim(),ano_fabricacao:moto.ano_fabricacao===''?null:+moto.ano_fabricacao,ano_modelo:moto.ano_modelo===''?null:+moto.ano_modelo,origem:'orcamento'}
        const {data,error}=await supabase.from('veiculos').insert(reg).select('id').single()
        if(!error)veiculoId=data.id
        else if(error.code==='23505'){const {data:f}=await supabase.from('veiculos').select('id').eq('oficina_id',officeId).eq('placa',placa).maybeSingle();veiculoId=f?.id||null}
        if(veiculoId)setMoto(m=>({...m,veiculo_id:veiculoId}))
      }
      const {data,error}=await supabase.rpc('salvar_orcamento',{
        p_orcamento:{id:orc.id,oficina_id:officeId,veiculo_id:veiculoId,placa:placa||null,marca:moto.marca,modelo:moto.modelo,ano_fabricacao:moto.ano_fabricacao,ano_modelo:moto.ano_modelo,cliente_nome:cliente.nome,cliente_telefone:soDigitos(cliente.telefone),observacoes:obs},
        p_itens:validos.map(i=>({tipo:i.tipo,descricao:i.descricao.trim(),quantidade:num(i.quantidade),valor_unitario:num(i.valor_unitario)}))
      })
      if(error)throw error
      const salvo={id:data.id,numero:data.numero,numero_os:orc.numero_os,status:data.status}
      setOrc(salvo);setItens(validos);setSujo(false);setAviso(`Orçamento #${data.numero} salvo.`)
      return salvo
    }catch(err){
      setAviso(err?.message||'Não foi possível salvar.');return null
    }finally{setBusy(false)}
  }

  async function mudarStatus(novoStatus){
    const salvo=sujo||!orc.id?await salvar():orc
    if(!salvo)return
    setBusy(true)
    const {data,error}=await supabase.rpc('alterar_status_orcamento',{p_id:salvo.id,p_status:novoStatus})
    setBusy(false)
    if(error){setAviso(error.message);return}
    setOrc(o=>({...o,status:data.status,numero_os:data.numero_os??o.numero_os}))
    setAviso(data.status==='em_servico'&&data.numero_os?`OS #${data.numero_os} aberta.`:`Situação: ${statusOrcamento[data.status]}.`)
    if(novoStatus==='em_servico'){setSujo(false);setTimeout(()=>onConcluido?onConcluido('os'):onBack(),250)}
  }

  function montarMensagem(numero){
    const desc=[moto.marca,moto.modelo].filter(Boolean).join(' ')
    const anos=moto.ano_fabricacao||moto.ano_modelo?` ${moto.ano_fabricacao||'-'}/${moto.ano_modelo||'-'}`:''
    const linhas=[`Olá, *${cliente.nome.trim()}*! 👋`,'',`🏍️ *ORÇAMENTO Nº ${numero}*`,`🏪 *${office.nome_fantasia||'Oficina'}*`,'',`*Veículo:* ${desc||'Não informado'}${anos}`,moto.placa?`*Placa:* ${normPlaca(moto.placa)}`:'','', 'Confira os itens do orçamento:'].filter(Boolean)
    let total=0
    const bloco=(tipo,titulo,icone)=>{const lista=itens.filter(i=>i.tipo===tipo&&i.descricao.trim());if(!lista.length)return;linhas.push('',`${icone} *${titulo}*`);for(const i of lista){const valor=totalItem(i);total+=valor;linhas.push(`• ${i.descricao.trim()}`,`  ${num(i.quantidade)} x ${brl(num(i.valor_unitario))} = *${brl(valor)}*`)}}
    bloco('peca','PEÇAS','⚙️');bloco('servico','MÃO DE OBRA','🛠️')
    linhas.push('','━━━━━━━━━━━━━━━━━━',`💰 *VALOR TOTAL: ${brl(total)}*`,'━━━━━━━━━━━━━━━━━━')
    if(obs.trim())linhas.push('','📝 *Observações:*',obs.trim())
    linhas.push('','✅ Para aprovar este orçamento, responda esta mensagem.','Ficamos à disposição para qualquer dúvida.')
    if(office.whatsapp||office.telefone)linhas.push('',`📲 *Contato:* ${office.whatsapp||office.telefone}`)
    linhas.push('',`Obrigado por escolher a *${office.nome_fantasia||'nossa oficina'}*!`)
    return linhas.join('\n')
  }
async function prepararEnvio(e){
    e.preventDefault()
    const tel=soDigitos(cliente.telefone)
    if(!cliente.nome.trim()||![10,11].includes(tel.length)){setAviso('Informe o nome e o telefone com DDD.');return}
    const salvo=sujo||!orc.id?await salvar():orc
    if(!salvo)return
    const texto=montarMensagem(salvo.numero)
    setEnvio({link:`https://wa.me/55${tel}?text=${encodeURIComponent(texto)}`,texto})
    setAviso('Mensagem pronta. Toque em "Abrir no WhatsApp" para enviar.')
  }

  async function marcarEnviado(){
    if(!orc.id)return
    const {error}=await supabase.rpc('marcar_orcamento_enviado',{p_id:orc.id,p_nome:cliente.nome.trim(),p_telefone:soDigitos(cliente.telefone)})
    if(error){setAviso(error.message);return}
    setOrc(x=>({...x,status:x.status==='rascunho'?'aguardando_autorizacao':x.status}));setSujo(false)
    setTimeout(()=>onConcluido?onConcluido('orcamentos'):onBack(),250)
  }

  async function copiar(){
    try{await navigator.clipboard.writeText(envio.texto);setAviso('Mensagem copiada.')}catch{setAviso('Não foi possível copiar automaticamente.')}
  }

  const linha=i=><div className="orc-item" key={i.uid}>
    <input className="oi-desc" aria-label="Descrição" placeholder={i.tipo==='servico'?'Ex.: Troca de óleo':'Ex.: Filtro de óleo'} list={'cat-'+i.tipo} value={i.descricao} disabled={!editavel} onChange={e=>alterar(i.uid,'descricao',e.target.value)}/>
    <input className="oi-qtd" aria-label="Quantidade" type="number" min="0" step="any" inputMode="decimal" value={i.quantidade} disabled={!editavel} onChange={e=>alterar(i.uid,'quantidade',e.target.value)}/>
    <input className="oi-val" aria-label="Valor unitário" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0,00" value={i.valor_unitario} readOnly={perfil==='mecanico'} disabled={!editavel} onChange={e=>alterar(i.uid,'valor_unitario',e.target.value)}/>
    <span className="oi-total">{brl(totalItem(i))}</span>
    {editavel?<button type="button" className="oi-del" aria-label={`Remover ${i.descricao||'item'}`} onClick={()=>remover(i.uid)}>×</button>:<span/>}
  </div>

  const secao=(tipo,nome,sub)=>{
    const l=itens.filter(i=>i.tipo===tipo)
    return <section className="card orc-section">
      <div className="section-head"><div><h2>{nome}</h2><small>{sub}</small></div><strong>{brl(tipo==='servico'?totais.s:totais.p)}</strong></div>
      {l.length?<div className="orc-items"><div className="orc-item orc-item-head" aria-hidden="true"><span>Descrição</span><span>Qtd</span><span>Valor un.</span><span>Total</span><span/></div>{l.map(linha)}</div>:<p className="hint">Nenhum item adicionado.</p>}
      {editavel&&<button type="button" className="secondary btn-auto" onClick={()=>adicionar(tipo)}>+ Adicionar {tipo==='servico'?'serviço':'peça'}</button>}
    </section>
  }

  const voltar=()=>{if(podeDescartar())onBack()}
  return <main className="shell app-shell" style={{'--brand':office.cor_primaria||'#F58220'}}>
    <TopBar brandMark={brandMark} titulo={titulo} subtitulo={subtitulo} onPlate={p=>novo(p)} onBack={voltar}/>
    {['servico','peca'].map(t=><datalist key={t} id={'cat-'+t}>{catalogo.filter(c=>c.tipo===t).map(c=><option key={c.descricao} value={c.descricao}/>)}</datalist>)}
    <div className="orc-title">
      <div><span className="eyebrow">{os&&orc.numero_os?`ORDEM DE SERVIÇO #${orc.numero_os}`:`ORÇAMENTO ${orc.numero?`#${orc.numero}`:'NOVO'}`}</span><h1>{[moto.marca,moto.modelo].filter(Boolean).join(' ')||'Nova moto'}</h1></div>
      <span className={'st st-'+orc.status}>{statusOrcamento[orc.status]||orc.status}</span>
    </div>
    <section className="card orc-moto">
      <div className="section-head"><h2>Moto</h2>{moto.placa&&<PlacaVisual placa={moto.placa}/>}</div>
      {!pronto?<p className="notice" role="status">{aviso||'Carregando...'}</p>:<>
        <div className="formgrid moto-grid">
          {camposMoto.map(([k,l])=><label key={k}>{l}<input value={moto[k]} disabled={!editavel||busy} inputMode={k.startsWith('ano')?'numeric':undefined} maxLength={k==='placa'?7:k.startsWith('ano')?4:60} onChange={e=>mudarMoto(k,k==='placa'?normPlaca(e.target.value):k.startsWith('ano')?e.target.value.replace(/\D/g,''):e.target.value)}/></label>)}
          {categorias.length>1&&!moto.veiculo_id&&<label>Tipo de veículo<select value={moto.categoria_id} disabled={!editavel||busy} onChange={e=>mudarMoto('categoria_id',e.target.value)}>{categorias.map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>}
        </div>
        {moto.veiculo_id&&<p className="hint">Moto vinculada ao cadastro de veículos. <button type="button" className="link-btn" onClick={()=>{if(podeDescartar())onVehicles()}}>Ver ficha completa</button></p>}
        <p className="notice" role="status" aria-live="polite">{aviso}</p>
      </>}
    </section>
    {pronto&&<>
      {orc.id&&acoesPerfil.length>0&&<section className="card status-acoes">
        <h2>Situação</h2>
        <div className="orc-actions">{acoesPerfil.map(([s,l,c])=><button key={s} type="button" className={'btn-auto '+(c||'secondary')} disabled={busy} onClick={()=>mudarStatus(s)}>{l}</button>)}</div>
      </section>}
      {secao('servico','Serviços','Mão de obra')}
      {secao('peca','Peças','Peças aplicadas no serviço')}
      <section className="card"><label>Observações<textarea rows={3} value={obs} disabled={!editavel} onChange={e=>{setObs(e.target.value);setSujo(true)}}/></label></section>
      <section className="card orc-total">
        <div className="tot-row"><span>Serviços</span><span>{brl(totais.s)}</span></div>
        <div className="tot-row"><span>Peças</span><span>{brl(totais.p)}</span></div>
        <div className="tot-row tot-main"><span>Total</span><strong>{brl(totais.t)}</strong></div>
        <div className="orc-actions">
          {editavel&&<button type="button" className="btn-auto" disabled={busy} onClick={salvar}>{busy?'Salvando...':'Salvar'}</button>}
          {!os&&editavel&&<button type="button" className="secondary btn-auto" disabled={busy} onClick={()=>setPainelEnvio(v=>!v)}>Enviar ao cliente</button>}
        </div>
        {painelEnvio&&!os&&<form className="envio" onSubmit={prepararEnvio}>
          <div className="section-head"><h3>Dados do cliente</h3><button type="button" className="btn-danger btn-auto btn-fechar" onClick={()=>setPainelEnvio(false)}>Fechar</button></div>
          <div className="formgrid">
            <label>Nome<input required value={cliente.nome} maxLength={80} onChange={e=>{setCliente(c=>({...c,nome:e.target.value}));setEnvio({link:'',texto:''})}}/></label>
            <label>Telefone / WhatsApp<input required inputMode="numeric" maxLength={15} placeholder="(32) 99999-9999" value={cliente.telefone} onChange={e=>{setCliente(c=>({...c,telefone:mascaraTelefone(e.target.value)}));setEnvio({link:'',texto:''})}}/></label>
          </div>
          <p className="hint">O cadastro completo do cliente será feito quando o orçamento virar ordem de serviço.</p>
          <button className="btn-auto" disabled={busy}>Salvar e gerar mensagem</button>
          {envio.link&&<div className="envio-ok">
            <a className="btn-whats" href={envio.link} target="_blank" rel="noopener noreferrer" onClick={marcarEnviado}>Abrir no WhatsApp</a>
            <button type="button" className="secondary btn-auto" onClick={copiar}>Copiar mensagem</button>
          </div>}
        </form>}
      </section>
    </>}
    <BottomNav perfil={perfil} active="orcamento" onHome={()=>{if(podeDescartar())onHome()}} onVehicles={()=>{if(podeDescartar())onVehicles()}} onOrcamento={voltar} onSettings={()=>{if(podeDescartar())onSettings()}}/>
  </main>
}
