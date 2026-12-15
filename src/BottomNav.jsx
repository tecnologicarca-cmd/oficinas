import { useEffect, useState } from 'react'

const svg=d=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
const IC={
  inicio:svg(<><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></>),
  veiculos:svg(<><circle cx="5.5" cy="16.5" r="3"/><circle cx="18.5" cy="16.5" r="3"/><path d="M5.5 16.5l4-7h4l5 7M12.5 9.5l-1.5-3h3"/></>),
  orcamento:svg(<><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M13 10v6"/></>),
  ajustes:svg(<><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15.1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4.2V4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></>)
}

export default function BottomNav({active,onHome,onVehicles,onOrcamento,onSettings,perfil='admin'}){
  const [ia,setIa]=useState(false)
  useEffect(()=>{
    if(!ia)return
    const esc=e=>{if(e.key==='Escape')setIa(false)}
    window.addEventListener('keydown',esc)
    return()=>window.removeEventListener('keydown',esc)
  },[ia])
  const ir=fn=>()=>{setIa(false);fn&&fn()}
  const item=(key,label,fn,main)=><button type="button" className={'bnav-item'+(main?' bnav-main':'')+(active===key?' ativo':'')} aria-current={active===key?'page':undefined} onClick={fn}><span className="bnav-ic">{IC[key]}</span><span className="bnav-lb">{label}</span></button>
  return <>
    <button type="button" className="ia-robo-fab" aria-label="Abrir assistente IA" aria-expanded={ia} onClick={()=>setIa(true)}><img src="/ia-robo.png" alt=""/><span>IA</span></button>
    {ia&&<div className="ia-overlay" onClick={e=>{if(e.target===e.currentTarget)setIa(false)}}>
      <section className="ia-sheet" role="dialog" aria-modal="true" aria-label="Assistente IA">
        <div className="ia-head"><strong className="ia-titulo"><img src="/ia-robo.png" alt="" className="ia-robo-mini"/> Assistente IA</strong><button type="button" className="btn-danger btn-auto" onClick={()=>setIa(false)}>Fechar</button></div>
        <div className="ia-acoes">
          {perfil!=='mecanico'&&<button type="button" className="ia-acao" onClick={ir(onOrcamento)}><strong>Montar orçamento</strong><span>Digite a placa e adicione serviços e peças</span></button>}
          <button type="button" className="ia-acao" onClick={ir(onVehicles)}><strong>Consultar veículo</strong><span>Ficha técnica, FIPE e bateria</span></button>
          <button type="button" className="ia-acao" onClick={ir(onHome)}><strong>Situação da oficina</strong><span>Orçamentos e OS do dia</span></button>
        </div>
        <p className="hint">Sugestões automáticas de peças, mão de obra e mensagens de WhatsApp serão ligadas na etapa de integração da IA.</p>
      </section>
    </div>}
    <nav className="bnav" aria-label="Navegação principal">
      {item('inicio','Início',onHome)}
      {item('veiculos','Veículos',onVehicles)}
      {item('orcamento',perfil==='mecanico'?'OS':'Orçamento',onOrcamento,true)}
      {perfil==='admin'&&item('ajustes','Configurações',onSettings)}
    </nav>
  </>
}

