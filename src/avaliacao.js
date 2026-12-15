const meses=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez']
export const mesLabel=m=>{const [a,b]=String(m||'').split('-');const i=Number(b)-1;return a&&i>=0&&i<12?`${meses[i]}/${a}`:String(m||'')}
export const pct=v=>(v>0?'+':'')+(v*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%'
export function analisarFipe(fipe,margem=10){
  const atual=Number(fipe?.price)
  if(!fipe||!Number.isFinite(atual)||atual<=0)return null
  const hist=(fipe.price_history||[]).map(h=>({mes:h.month,preco:Number(h.price)})).filter(h=>h.mes&&Number.isFinite(h.preco)&&h.preco>0).sort((a,b)=>a.mes<b.mes?-1:1)
  const ultimos=hist.slice(-6)
  const vars=[];for(let i=1;i<ultimos.length;i++)vars.push((ultimos[i].preco-ultimos[i-1].preco)/ultimos[i-1].preco)
  const media=vars.length?vars.reduce((a,b)=>a+b,0)/vars.length:0
  const ult=hist[hist.length-1],ant=hist.length>=2?hist[hist.length-2]:null
  const var12=ant?(ult.preco-ant.preco)/ant.preco:null
  const m=Math.min(50,Math.max(0,Number(margem)||0))
  const precoMax=Math.round(atual*(1+Math.min(media,0)))
  const melhor=Math.round(precoMax*(1-m/100))
  const projecao=Math.round(atual*(1+media))
  return {hist,atual,media,anosMedia:vars.length,var12,ult,ant,precoMax,melhor,projecao,margem:m}
}
