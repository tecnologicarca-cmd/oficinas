import TopBar from './TopBar'
import BottomNav from './BottomNav'
import PainelDia from './PainelDia'

export default function OrcamentosPage({perfil,officeId,office,brandMark,titulo,subtitulo,onBack,onPlate,onNovo,onAbrir,onVehicles,onSettings}){
  return <main className="shell app-shell" style={{'--brand':office.cor_primaria||'#F58220'}}>
    <TopBar brandMark={brandMark} titulo={titulo} subtitulo={subtitulo} onPlate={onPlate} onBack={onBack}/>
    <div className="orc-title">
      <div><span className="eyebrow">ORÇAMENTOS E ORDENS DE SERVIÇO</span><h1>Hoje e em aberto</h1></div>
      <button type="button" className="link-btn" onClick={onNovo}>Moto sem placa? Orçamento manual</button>
    </div>
    <PainelDia officeId={officeId} titulo="Relação" onAbrir={onAbrir}/>
    <BottomNav perfil={perfil} active="orcamento" onHome={onBack} onVehicles={onVehicles} onOrcamento={()=>window.scrollTo({top:0,behavior:'smooth'})} onSettings={onSettings}/>
  </main>
}

