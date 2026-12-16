import TopBar from './TopBar'
import BottomNav from './BottomNav'
import PainelDia from './PainelDia'

export default function OrcamentosPage({perfil,modo,officeId,office,brandMark,titulo,subtitulo,onBack,onHome,onPlate,onNovo,onAbrir,onAbrirOS,onVehicles,onSettings}){
  const os=modo==='os'
  return <main className="shell app-shell" style={{'--brand':office.cor_primaria||'#F58220'}}>
    <TopBar brandMark={brandMark} titulo={titulo} subtitulo={subtitulo} onPlate={onPlate} onBack={onBack}/>
    <div className="orc-title">
      <div><span className="eyebrow">{os?'ORDENS DE SERVIÇO':'ORÇAMENTOS'}</span><h1>{os?'Ordens de serviço':'Orçamentos'}</h1></div>
      {!os&&<button type="button" className="link-btn" onClick={onNovo}>Moto sem placa? Orçamento manual</button>}
    </div>
    <PainelDia modo={modo} perfil={perfil} officeId={officeId} titulo={os?'Ordens em andamento':'Orçamentos em aberto'} onAbrir={onAbrir} onAbrirOS={onAbrirOS}/>
    <BottomNav perfil={perfil} active="orcamento" onHome={onHome} onVehicles={onVehicles} onOrcamento={onBack} onSettings={onSettings}/>
  </main>
}
