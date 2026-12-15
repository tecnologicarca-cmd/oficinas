export const normPlaca=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,7)
export const placaValida=v=>/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(v)
export const tipoPlaca=v=>{const p=normPlaca(v);return p.length>=5&&/[0-9]/.test(p[4])?'antiga':'mercosul'}
export const exibirPlaca=v=>{const p=normPlaca(v);return tipoPlaca(p)==='antiga'&&p.length>3?p.slice(0,3)+'-'+p.slice(3):p}
export const soDigitos=v=>String(v||'').replace(/\D/g,'')
export const brl=v=>{const n=Number(v);return (Number.isFinite(n)?n:0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}
export function mascaraTelefone(v){const d=soDigitos(v).slice(0,11);if(!d)return '';if(d.length<=2)return '('+d;const n=d.length===11?5:4;return '('+d.slice(0,2)+') '+d.slice(2,2+n)+(d.length>2+n?'-'+d.slice(2+n):'')}
export const statusOrcamento={rascunho:'Em elaboração',aguardando_autorizacao:'Aguardando autorização',recusado:'Recusado',em_servico:'Em serviço',aguardando_pecas:'Aguardando peças',pronto:'Pronto',aguardando_retirada:'Aguardando retirada',entregue:'Entregue'}
export const statusAbertos=['rascunho','aguardando_autorizacao','em_servico','aguardando_pecas','pronto','aguardando_retirada']
export const ehOS=s=>['em_servico','aguardando_pecas','pronto','aguardando_retirada','entregue'].includes(s)
