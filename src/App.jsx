import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import './App.css'
import Veiculos from './Veiculos'
import CategoriasOficina from './CategoriasOficina'
import HomeHub from './HomeHub'
import Orcamento from './Orcamento'
import OrcamentosPage from './OrcamentosPage'
import OrcamentosMenu from './OrcamentosMenu'
import ConfigHub from './ConfigHub'
import Usuarios from './Usuarios'
import AvaliacaoCompra from './AvaliacaoCompra'
import BottomNav from './BottomNav'

const empty = { nome_fantasia: '', razao_social: '', cnpj: '', telefone: '', whatsapp: '', email: '', endereco: '', cidade: '', estado: '', cep: '', cor_primaria: '#F58220', cor_secundaria: '#202020', logo_url: '', logradouro: '', numero: '', complemento: '', bairro: '', logo_zoom: 100, logo_x: 0, logo_y: 0 }
const ufs=['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO']
const digits=v=>String(v||'').replace(/\D/g,'')
function maskDoc(v){const d=digits(v).slice(0,14);if(d.length<=11)return d.replace(/^(\d{3})(\d)/,'$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/,'$1.$2.$3').replace(/\.(\d{3})(\d)/,'.$1-$2');return d.replace(/^(\d{2})(\d)/,'$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/,'$1.$2.$3').replace(/\.(\d{3})(\d)/,'.$1/$2').replace(/(\d{4})(\d)/,'$1-$2')}
function maskPhone(v){const d=digits(v).slice(0,11);if(!d)return '';if(d.length<=2)return '('+d;const n=d.length===11?5:4;return '('+d.slice(0,2)+') '+d.slice(2,2+n)+(d.length>2+n?'-'+d.slice(2+n):'')}
function maskCep(v){const d=digits(v).slice(0,8);return d.length>5?d.slice(0,5)+'-'+d.slice(5):d}
const fields=[['nome_fantasia','Nome fantasia',true],['razao_social','Razao social'],['cnpj','CPF / CNPJ'],['telefone','Telefone'],['whatsapp','WhatsApp'],['email','E-mail comercial'],['cep','CEP'],['logradouro','Logradouro'],['numero','Numero'],['complemento','Complemento'],['bairro','Bairro'],['cidade','Cidade'],['estado','UF']]
function message(error) { return error?.message || 'Nao foi possivel concluir a operacao.' }
export default function App() {
  const [session, setSession] = useState(null)
  const [checking, setChecking] = useState(true)
  const [loginEmail, setLoginEmail] = useState('')
  const [password, setPassword] = useState('')
  const [officeId, setOfficeId] = useState(null)
  const [office, setOffice] = useState(empty)
  const [isAdmin, setIsAdmin] = useState(false)
 const [perfil,setPerfil] = useState(null)
  const [file, setFile] = useState(null)
  const [logoSrc, setLogoSrc] = useState('')
  const [busy, setBusy] = useState(false)
  const [cepBusy, setCepBusy] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showVehicles,setShowVehicles] = useState(false)
  const [orcamento,setOrcamento] = useState(null)
  const [listaOrc,setListaOrc] = useState(false)
  const [modoLista,setModoLista] = useState('')
  useEffect(()=>{ if(!listaOrc) setModoLista('') },[listaOrc])
  const [configMenu,setConfigMenu] = useState(false)
  const [usuariosPage,setUsuariosPage] = useState(false)
  const [avaliacao,setAvaliacao] = useState(false)
  const [notice, setNotice] = useState('')
const nomeOficina = office.nome_fantasia || 'Oficinas'
const partesNome = nomeOficina.trim().split(/\s+/)
const tituloOficina = partesNome.length > 2 ? partesNome.slice(0, 2).join(' ') : nomeOficina
const subtituloOficina = partesNome.length > 2 ? partesNome.slice(2).join(' ') : ''
const brandMark = logoSrc ? <span className="mark mark-logo"><img src={logoSrc} alt="" /></span> : <span className="mark">{nomeOficina.trim().charAt(0).toUpperCase()}</span>

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setNotice(message(error))
      setSession(data?.session ?? null)
      setChecking(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) { setOfficeId(null); setOffice(empty); setLogoSrc(''); setIsAdmin(false); setPerfil(null); return }
    let active = true
    async function load() {
      const { data: links, error: linkError } = await supabase.from('oficina_usuarios')
        .select('oficina_id,perfil').eq('usuario_id', session.user.id).limit(1)
      if (!active) return
      if (linkError) { setNotice(message(linkError)); return }
      if (!links?.length) { setNotice('Usuario sem oficina vinculada. Consulte o administrador.'); return }
      const link = links[0]
      const { data, error } = await supabase.from('oficinas').select('*').eq('id', link.oficina_id).single()
      if (!active) return
      if (error) { setNotice(message(error)); return }
      setOfficeId(data.id); setOffice({ ...empty, ...data, cnpj:maskDoc(data.cnpj),telefone:maskPhone(data.telefone),whatsapp:maskPhone(data.whatsapp),cep:maskCep(data.cep) }); setIsAdmin(link.perfil === 'admin'); setPerfil(link.perfil)
      if (data.logo_url) {
        const { data: signed, error: signError } = await supabase.storage.from('logos-oficinas').createSignedUrl(data.logo_url, 3600)
        if (active) { if (signError) setNotice(message(signError)); else setLogoSrc(signed.signedUrl) }
      }
    }
    load()
    return () => { active = false }
  }, [session])

  async function login(event) {
    event.preventDefault(); setBusy(true); setNotice('')
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail, password })
    if (error) setNotice(message(error))
    setBusy(false)
  }

  async function buscarCep(){
    const cep=digits(office.cep)
    if(cep.length!==8){setNotice('Informe CEP com 8 digitos.');return}
    setCepBusy(true);setNotice('Consultando ViaCEP...')
    try{
      const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),8000)
      let response
      try{response=await fetch(`https://viacep.com.br/ws/${cep}/json/`,{signal:controller.signal})}finally{clearTimeout(timer)}
      if(!response.ok)throw new Error('Falha ao consultar CEP')
      const info=await response.json();if(info.erro)throw new Error('CEP nao encontrado')
      setOffice(prev=>({...prev,cep:maskCep(cep),logradouro:info.logradouro||prev.logradouro,bairro:info.bairro||prev.bairro,cidade:info.localidade||prev.cidade,estado:info.uf||prev.estado}))
      setNotice('Endereco localizado. Confira numero e complemento.')
    }catch(error){setNotice(error.name==='AbortError'?'Consulta demorou demais.':error.message)}finally{setCepBusy(false)}
  }
  async function save(event) {
    event.preventDefault()
    if (!officeId || !isAdmin) return
    if (!office.nome_fantasia.trim()) { setNotice('Informe o nome fantasia.'); return }
    if (file && (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024)) {
      setNotice('Escolha PNG, JPG ou WEBP de ate 2 MB.'); return
    }
    setBusy(true); setNotice('Salvando configuracoes...')
    const editable = [...fields.map(([key]) => key), 'cor_primaria', 'cor_secundaria']
    const payload = Object.fromEntries(editable.map(key => [key, office[key] || null]))
    payload.configuracao_concluida = true
    payload.logo_zoom=Number(office.logo_zoom);payload.logo_x=Number(office.logo_x);payload.logo_y=Number(office.logo_y)
    payload.cnpj=digits(office.cnpj)||null;payload.telefone=digits(office.telefone)||null;payload.whatsapp=digits(office.whatsapp)||null;payload.cep=digits(office.cep)||null
    if (file) {
      const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[file.type]
      const path = `${officeId}/logo-${Date.now()}.${ext}`
      const { error: uploadError } = await supabase.storage.from('logos-oficinas').upload(path, file, { contentType: file.type, upsert: false })
      if (uploadError) { setNotice(message(uploadError)); setBusy(false); return }
      payload.logo_url = path
    }
    const { data, error } = await supabase.from('oficinas').update(payload).eq('id', officeId).select('*').single()
    if (error) { setNotice(message(error)); setBusy(false); return }
    setOffice({ ...empty, ...data, cnpj:maskDoc(data.cnpj),telefone:maskPhone(data.telefone),whatsapp:maskPhone(data.whatsapp),cep:maskCep(data.cep) }); setFile(null)
    if (data.logo_url) {
      const { data: signed } = await supabase.storage.from('logos-oficinas').createSignedUrl(data.logo_url, 3600)
      setLogoSrc(signed?.signedUrl || '')
    }
    setNotice('Configuracoes salvas com sucesso!'); setShowSettings(false); setBusy(false)
  }

  if (!supabase) return <main className="shell"><div className="card"><h1>Oficinas</h1><p>Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no .env.local e reinicie o Vite.</p></div></main>
  if (checking) return <main className="shell"><p>Carregando...</p></main>
  if (!session) return <main className="shell login"><div className="brand"><span className="mark">O</span><div><strong>OFICINAS</strong><small>Gestao inteligente para oficinas</small></div></div><section className="card"><span className="eyebrow">ACESSO ADMINISTRATIVO</span><h1>Bem-vindo de volta</h1><p>Entre para gerenciar sua oficina.</p><form onSubmit={login}><label>E-mail<input type="email" autoComplete="username" required value={loginEmail} onChange={e=>setLoginEmail(e.target.value)} /></label><label>Senha<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} /></label><button disabled={busy}>{busy ? 'Entrando...' : 'Entrar no Oficinas'}</button></form><p className="notice" role="status">{notice}</p></section></main>
  if (officeId && office.configuracao_concluida && showVehicles) return <Veiculos perfil={perfil} officeId={officeId} isAdmin={isAdmin} office={office} brandMark={brandMark} titulo={tituloOficina} subtitulo={subtituloOficina} onBack={()=>setShowVehicles(false)} onHome={()=>{setShowVehicles(false);setListaOrc(false);setConfigMenu(false)}} onOrcamentos={()=>{setShowVehicles(false);setConfigMenu(false);setListaOrc(true)}} onSettings={()=>{setShowVehicles(false);setListaOrc(false);setConfigMenu(true)}}/>
  if (officeId && office.configuracao_concluida && orcamento && !showSettings) return <Orcamento perfil={perfil} officeId={officeId} isAdmin={isAdmin} office={office} brandMark={brandMark} titulo={tituloOficina} subtitulo={subtituloOficina} inicial={orcamento} onBack={()=>{setOrcamento(null);setListaOrc(true)}} onConcluido={destino=>{setOrcamento(null);setListaOrc(true);setModoLista(destino)}} onHome={()=>{setOrcamento(null);setListaOrc(false)}} onVehicles={()=>{setOrcamento(null);setShowVehicles(true)}} onSettings={()=>{setOrcamento(null);setListaOrc(false);setConfigMenu(true)}}/>
if (officeId && office.configuracao_concluida && listaOrc && !modoLista && !showSettings) return <OrcamentosMenu perfil={perfil} officeId={officeId} office={office} brandMark={brandMark} titulo={tituloOficina} subtitulo={subtituloOficina} onBack={()=>setListaOrc(false)} onPlate={placa=>setOrcamento({placa,key:Date.now()})} onModo={setModoLista} onVehicles={()=>{setListaOrc(false);setShowVehicles(true)}} onSettings={()=>{setListaOrc(false);setConfigMenu(true)}}/>
  if (officeId && office.configuracao_concluida && listaOrc && modoLista && !showSettings) return <OrcamentosPage perfil={perfil} modo={modoLista} officeId={officeId} office={office} brandMark={brandMark} titulo={tituloOficina} subtitulo={subtituloOficina} onBack={()=>setModoLista('')} onHome={()=>{setModoLista('');setListaOrc(false)}} onPlate={placa=>setOrcamento({placa,key:Date.now()})} onNovo={()=>setOrcamento({placa:'',key:Date.now()})} onAbrir={id=>setOrcamento({id,key:Date.now()})} onAbrirOS={()=>setModoLista('os')} onVehicles={()=>{setListaOrc(false);setShowVehicles(true)}} onSettings={()=>{setListaOrc(false);setConfigMenu(true)}}/>
  if (officeId && office.configuracao_concluida && perfil === 'admin' && usuariosPage && !showSettings) return <Usuarios perfil={perfil} officeId={officeId} office={office} brandMark={brandMark} titulo={tituloOficina} subtitulo={subtituloOficina} onBack={()=>setUsuariosPage(false)} onHome={()=>{setUsuariosPage(false);setConfigMenu(false)}} onVehicles={()=>{setUsuariosPage(false);setConfigMenu(false);setShowVehicles(true)}} onOrcamentos={()=>{setUsuariosPage(false);setConfigMenu(false);setListaOrc(true)}} onSettings={()=>setUsuariosPage(false)}/>
  if (officeId && office.configuracao_concluida && perfil === 'admin' && configMenu && !showSettings) return <ConfigHub perfil={perfil} officeId={officeId} isAdmin={isAdmin} onUsuarios={()=>setUsuariosPage(true)} office={office} brandMark={brandMark} titulo={tituloOficina} subtitulo={subtituloOficina} onBack={()=>setConfigMenu(false)} onLoja={()=>setShowSettings(true)} onVehicles={()=>{setConfigMenu(false);setShowVehicles(true)}} onOrcamentos={()=>{setConfigMenu(false);setListaOrc(true)}} onSignOut={()=>supabase.auth.signOut()}/>
  if (officeId && office.configuracao_concluida && avaliacao && !showSettings) return <AvaliacaoCompra perfil={perfil} officeId={officeId} office={office} brandMark={brandMark} titulo={tituloOficina} subtitulo={subtituloOficina} onBack={()=>setAvaliacao(false)} onVehicles={()=>{setAvaliacao(false);setShowVehicles(true)}} onOrcamentos={()=>{setAvaliacao(false);setListaOrc(true)}} onSettings={()=>{setAvaliacao(false);setConfigMenu(true)}}/>
  
if (officeId && office.configuracao_concluida && (!showSettings || perfil !== 'admin')) return <HomeHub perfil={perfil} officeId={officeId} office={office} brandMark={brandMark} titulo={tituloOficina} subtitulo={subtituloOficina} onPlate={placa=>setOrcamento({placa,key:Date.now()})} onOrcamentos={()=>setListaOrc(true)} onAbrirOrcamento={id=>setOrcamento({id,key:Date.now()})} onVehicles={()=>setShowVehicles(true)} onSettings={()=>setConfigMenu(true)} onAvaliacao={()=>setAvaliacao(true)} onSignOut={()=>supabase.auth.signOut()}/>
  
return <main className="shell"><header className="top"><div className="brand">{brandMark}<div><strong>{tituloOficina}</strong>{subtituloOficina && <small>{subtituloOficina}</small>}</div></div>{office.configuracao_concluida&&<button type="button" className="secondary" onClick={()=>setShowSettings(false)}>Voltar</button>}{!office.configuracao_concluida&&<button type="button" className="btn-danger btn-auto" onClick={()=>supabase.auth.signOut()}>Sair</button>}</header><div className="heading"><div><span className="eyebrow">CONFIGURACOES / IDENTIDADE</span><h1>Minha oficina</h1><p>Personalize os dados e a identidade visual do seu negocio.</p></div><span className="badge">{isAdmin ? 'Administrador' : 'Visualizacao'}</span></div><div className="grid"><section className="card"><h2>Dados da oficina</h2>{!officeId ? <p>Carregando oficina ou usuario sem vinculo.</p> : <form id="oficina-form" onSubmit={save}><div className="formgrid">{fields.map(([key,label,required])=><label key={key}>{label}{key==='estado'?<select disabled={!isAdmin||busy} value={office.estado||''} onChange={e=>setOffice({...office,estado:e.target.value})}><option value="">Selecione a UF</option>{ufs.map(uf=><option key={uf} value={uf}>{uf}</option>)}</select>:<input disabled={!isAdmin||busy} required={!!required} value={office[key]||''} inputMode={['cnpj','telefone','whatsapp','cep'].includes(key)?'numeric':undefined} maxLength={key==='cnpj'?18:key==='cep'?9:['telefone','whatsapp'].includes(key)?15:undefined} onChange={e=>{const raw=e.target.value;const value=key==='cnpj'?maskDoc(raw):['telefone','whatsapp'].includes(key)?maskPhone(raw):key==='cep'?maskCep(raw):raw;setOffice({...office,[key]:value})}}/>}{key==='cep'&&<button type="button" className="secondary" disabled={!isAdmin||busy||cepBusy} onClick={buscarCep}>{cepBusy?'Buscando...':'Buscar CEP'}</button>}</label>)}</div><h2>Cores da marca</h2><div className="formgrid"><label>Cor principal<input type="color" disabled={!isAdmin || busy} value={office.cor_primaria || '#F58220'} onChange={e=>setOffice({...office,cor_primaria:e.target.value})}/></label><label>Cor secundaria<input type="color" disabled={!isAdmin || busy} value={office.cor_secundaria || '#202020'} onChange={e=>setOffice({...office,cor_secundaria:e.target.value})}/></label></div><h2>Logomarca</h2><label>Enviar imagem (PNG, JPG ou WEBP, ate 2 MB)<input type="file" accept="image/png,image/jpeg,image/webp" disabled={!isAdmin || busy} onChange={e=>setFile(e.target.files?.[0] || null)}/></label>{isAdmin && <button disabled={busy}>{busy ? 'Salvando...' : 'Salvar configuracoes'}</button>}</form>}<p className="notice" role="status">{notice}</p></section><div className="categories-placement">{officeId && <CategoriasOficina officeId={officeId} isAdmin={isAdmin}/>}</div><aside className="card preview"><span className="eyebrow">PREVIA DA IDENTIDADE</span><div className="logoBox" style={{borderColor:office.cor_primaria||'#F58220'}}>{logoSrc ? <img src={logoSrc} alt="Logomarca da oficina" style={{transform:`translate(${Number(office.logo_x)||0}%,${Number(office.logo_y)||0}%) scale(${(Number(office.logo_zoom)??100)/100})`}} /> : <span>247<br/>GARAGE</span>}</div><h2>Enquadramento da logomarca</h2><div className="formgrid">{[['logo_zoom','Zoom',50,200],['logo_x','Horizontal',-100,100],['logo_y','Vertical',-100,100]].map(([key,label,min,max])=><label key={key}>{label}: {office[key]??(key==='logo_zoom'?100:0)}{key==='logo_zoom'?'%':''}<input type="range" min={min} max={max} disabled={!isAdmin||busy} value={office[key]??(key==='logo_zoom'?100:0)} onChange={e=>setOffice({...office,[key]:Number(e.target.value)})}/></label>)}</div><button type="button" className="secondary" disabled={!isAdmin||busy} onClick={()=>setOffice({...office,logo_zoom:100,logo_x:0,logo_y:0})}>Centralizar imagem</button><button type="submit" form="oficina-form" disabled={!isAdmin || busy}>Salvar identidade visual</button><p className="hint">O arquivo original permanece preservado.</p><h2>{office.nome_fantasia || '247 Garage Motorcycle Service'}</h2><p>{office.cidade || 'Sua cidade'} {office.estado ? `- ${office.estado}` : ''}</p><div className="colorbar"><span style={{background:office.cor_primaria||'#F58220'}}/><span style={{background:office.cor_secundaria||'#202020'}}/></div><p className="hint">Esta identidade sera usada nos documentos timbrados e na instalacao do aplicativo em uma proxima etapa.</p></aside></div>{office.configuracao_concluida&&<BottomNav perfil={perfil} active="ajustes" onHome={()=>{setShowSettings(false);setConfigMenu(false)}} onVehicles={()=>{setShowSettings(false);setConfigMenu(false);setShowVehicles(true)}} onOrcamento={()=>{setShowSettings(false);setConfigMenu(false);setListaOrc(true)}} onSettings={()=>setShowSettings(false)}/>}
</main>
}
