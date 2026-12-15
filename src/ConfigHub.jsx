import TopBar from './TopBar'
import BottomNav from './BottomNav'
import { Icone } from './HomeHub'

export default function ConfigHub({perfil,isAdmin,office,brandMark,titulo,subtitulo,onBack,onLoja,onUsuarios,onVehicles,onOrcamentos,onSignOut}){
  const so='Somente Gerente com acesso total'
  const itens=[
    {k:'cfg',t:'Ajustes da minha loja',d:isAdmin?'Dados, endereço, logomarca, cores e categorias atendidas':so,fn:onLoja,off:!isAdmin},
    {k:'usr',t:'Usuários',d:isAdmin?'Mecânico, Caixa, Gerente e Gerente com acesso total':so,fn:onUsuarios,off:!isAdmin}
  ]
  return <main className="shell app-shell" style={{'--brand':office.cor_primaria||'#F58220'}}>
    <TopBar brandMark={brandMark} titulo={titulo} subtitulo={subtitulo} onBack={onBack}/>
    <div className="orc-title"><div><span className="eyebrow">CONFIGURAÇÕES</span><h1>Configurações</h1></div></div>
    <section className="hub-grid config-grid" aria-label="Configurações">
      {itens.map(x=><button key={x.t} type="button" className="card hub-card" disabled={x.off} onClick={x.fn}><Icone k={x.k}/><strong>{x.t}</strong><span className="hub-sub">{x.d}</span></button>)}
    </section>
    <button type="button" className="btn-danger btn-auto btn-sair" onClick={onSignOut}>Sair do sistema</button>
    <BottomNav perfil={perfil} active="ajustes" onHome={onBack} onVehicles={onVehicles} onOrcamento={onOrcamentos} onSettings={()=>window.scrollTo({top:0,behavior:'smooth'})}/>
  </main>
}

