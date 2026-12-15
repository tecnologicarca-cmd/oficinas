import { useState } from 'react'
import { normPlaca, placaValida, tipoPlaca, exibirPlaca } from './placa'

export default function TopBar({brandMark,titulo,subtitulo,onPlate,onBack,acao='Orçamento'}){
  const [placa,setPlaca]=useState('')
  const [erro,setErro]=useState('')
  const hoje=new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long'})
  const tipo=tipoPlaca(placa)
  function enviar(e){
    e.preventDefault()
    const p=normPlaca(placa)
    if(!placaValida(p)){setErro('Placa inválida. Exemplo: ABC1D23 (Mercosul) ou ABC1234 (antiga).');return}
    setErro('');setPlaca('');onPlate(p)
  }
  return <header className="topbar">
    <div className="topbar-row">
      <div className="brand">{brandMark}<div className="brand-text"><strong>{titulo}</strong>{subtitulo&&<small>{subtitulo}</small>}</div></div>
      <div className="topbar-right">
        <span className="brand-date">{hoje}</span>
        {onBack&&<button type="button" className="secondary btn-auto btn-voltar" onClick={onBack}>← Voltar</button>}
      </div>
    </div>
    {onPlate&&<form className="plate-search" onSubmit={enviar} role="search">
      <div className={'plate-frame placa-'+tipo}>
        <span className="placa-topo" aria-hidden="true">{tipo==='mercosul'?<><span>BR</span><span>BRASIL</span><span className="placa-flag"/></>:<span>BRASIL</span>}</span>
        <input aria-label="Placa" placeholder={tipo==='mercosul'?'ABC1D23':'ABC-1234'} value={exibirPlaca(placa)} maxLength={8} autoComplete="off" onChange={e=>{setPlaca(normPlaca(e.target.value));setErro('')}}/>
      </div>
      <button type="submit" className="btn-auto plate-go">{acao}</button>
    </form>}
    {erro&&<p className="plate-error" role="alert">{erro}</p>}
  </header>
}
