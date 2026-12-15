import { brl } from './placa'
import { mesLabel } from './avaliacao'
export default function GraficoFipe({hist}){
  if(!hist||hist.length<2)return null
  const W=640,H=200,PX=36,PY=26
  const ps=hist.map(h=>h.preco),min=Math.min(...ps),max=Math.max(...ps),r=max-min||1
  const x=i=>PX+i*(W-2*PX)/(hist.length-1),y=v=>H-PY-(v-min)/r*(H-2*PY)
  const pts=hist.map((h,i)=>`${x(i)},${y(h.preco)}`).join(' ')
  return <figure className="fipe-graf">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Histórico FIPE de ${mesLabel(hist[0].mes)} a ${mesLabel(hist[hist.length-1].mes)}`}>
      <line x1={PX} x2={W-PX} y1={y(min)} y2={y(min)} className="fg-grade"/>
      <line x1={PX} x2={W-PX} y1={y(max)} y2={y(max)} className="fg-grade"/>
      <polyline points={pts} fill="none" stroke="var(--brand,#F58220)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>
      {hist.map((h,i)=><circle key={h.mes} cx={x(i)} cy={y(h.preco)} r={i===hist.length-1?6:4} fill="var(--brand,#F58220)"><title>{mesLabel(h.mes)}: {brl(h.preco)}</title></circle>)}
      <text x={PX} y={y(max)-8} className="fg-txt">máx. {brl(max)}</text>
      <text x={PX} y={y(min)+18} className="fg-txt">mín. {brl(min)}</text>
      <text x={PX} y={H-4} className="fg-txt">{mesLabel(hist[0].mes)}</text>
      <text x={W-PX} y={H-4} textAnchor="end" className="fg-txt">{mesLabel(hist[hist.length-1].mes)}</text>
    </svg>
  </figure>
}
