import { tipoPlaca, exibirPlaca } from './placa'
export default function PlacaVisual({placa,pequena}){
  const tipo=tipoPlaca(placa)
  return <span className={'placa placa-'+tipo+(pequena?' placa-sm':'')} aria-label={`Placa ${exibirPlaca(placa)||'não informada'}`}>
    <span className="placa-topo" aria-hidden="true">{tipo==='mercosul'?<><span>BR</span><span>BRASIL</span><span className="placa-flag"/></>:<span>BRASIL</span>}</span>
    <span className="placa-num">{exibirPlaca(placa)||'SEM PLACA'}</span>
  </span>
}
