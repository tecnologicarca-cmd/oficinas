import { createClient } from 'npm:@supabase/supabase-js@2'
const headers={'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers})
const norm=(s:string)=>s.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,7)
const numberOrNull=(v:unknown)=>v===null||v===undefined||v===''?null:(Number.isFinite(Number(v))?Number(v):null)
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return reply({ok:true})
 if(req.method!=='POST')return reply({error:'Metodo nao permitido'},405)
 const url=Deno.env.get('SUPABASE_URL')||''
 const anon=Deno.env.get('SUPABASE_ANON_KEY')||''
 const key=Deno.env.get('SIMPLES_API_KEY')
 if(!url||!anon||!key)return reply({error:'Configuracao incompleta no servidor'},503)
 const auth=req.headers.get('Authorization')||''
 if(!auth.startsWith('Bearer '))return reply({error:'Login obrigatorio'},401)
 const db=createClient(url,anon,{global:{headers:{Authorization:auth}}})
 const {data:{user},error:authError}=await db.auth.getUser()
 if(authError||!user)return reply({error:'Sessao invalida'},401)
 let body:Record<string,unknown>
 try{body=await req.json()}catch{return reply({error:'JSON invalido'},400)}
 const oficina=String(body.oficina_id||'');const placa=norm(String(body.placa||''))
 if(!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(placa))return reply({error:'Placa invalida'},400)
 const {data:member}=await db.from('oficina_usuarios').select('perfil').eq('oficina_id',oficina).eq('usuario_id',user.id).maybeSingle()
 if(!['admin','gerente','caixa','mecanico'].includes(member?.perfil))return reply({error:'Sem permissao'},403)
 const {data:existing,error:lookupError}=await db.from('veiculos').select('*').eq('oficina_id',oficina).eq('placa',placa).maybeSingle()
 if(lookupError)return reply({error:'Falha na busca interna'},500)
 if(existing)return reply({status:'interno',veiculo:existing})
 // CACHE_JSON_V1: tenta recuperar a resposta integral antes de reservar consulta paga.
 const {data:history,error:historyError}=await db.from('consultas_placas')
   .select('resposta_api,estado,criado_em')
   .eq('oficina_id',oficina).eq('placa',placa)
   .order('criado_em',{ascending:false}).limit(1).maybeSingle()
 if(historyError)return reply({status:'erro_cache'},500)
 if(history){
   const cached=history.resposta_api
   const info=cached?.vehicle_info
   if(!info?.brand||!info?.model){
     return reply({status:'ja_consultada',recuperavel:false})
   }
   const type=String(info.vehicle_type||'').toUpperCase()
   const preferred=/MOTO|MOTONETA|CICLOMOTOR/.test(type)?'motocicletas':
     /CAMINH/.test(type)?'caminhoes':/ONIBUS|Ãƒâ€NIBUS/.test(type)?'onibus':
     /AUTOMOVEL|AUTOMÃƒâ€œVEL/.test(type)?'automoveis':null
   const {data:allowed,error:categoryError}=await db.from('oficina_categorias')
     .select('categoria_id').eq('oficina_id',oficina)
   if(categoryError)return reply({status:'erro_categorias'},500)
   const ids=(allowed||[]).map((x:{categoria_id:string})=>x.categoria_id)
   const category=preferred&&ids.includes(preferred)?preferred:null
   if(!category)return reply({status:'categoria_indefinida',recuperavel:true})
   const year=(v:unknown)=>{const n=Number(v);return Number.isInteger(n)&&n>=1900&&n<=2100?n:null}
   const record={oficina_id:oficina,categoria_id:category,placa,
     marca:String(info.brand),modelo:String(info.model),
     ano_fabricacao:year(info.year),ano_modelo:year(info.model_year),
     cor:info.color||null,combustivel:info.fuel||null,
     origem:'simples_api_cache',dados_api:cached}
   const {data:created,error:insertError}=await db.from('veiculos').insert(record).select('*').single()
   if(insertError){
     if(insertError.code==='23505'){
       const {data:found}=await db.from('veiculos').select('*').eq('oficina_id',oficina).eq('placa',placa).maybeSingle()
       if(found)return reply({status:'interno',veiculo:found})
     }
     return reply({status:'erro_cadastro_cache',codigo:insertError.code},500)
   }
   return reply({status:'cache',veiculo:created})
 }
 const {data:reservation,error:reserveError}=await db.rpc('reservar_consulta_placa',{p_oficina:oficina,p_placa:placa})
 if(reserveError)return reply({error:'Falha na reserva'},500)
 if(reservation?.status!=='reservada')return reply({status:reservation?.status||'indisponivel'},reservation?.status==='limite_diario'?429:200)
 const finish=async(state:string,payload:unknown=null,http:number|null=null,err:string|null=null)=>{
  const {data,error}=await db.rpc('finalizar_consulta_placa',{p_id:reservation.id,p_estado:state,p_resposta:payload,p_http:http,p_erro:err})
  if(error||!data)console.error('Falha ao finalizar consulta',error?.code||'nao atualizada')
 }
 let payload:any=null;let http:number|null=null
 try{
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),30000)
  let response:Response
  try{response=await fetch('https://api.simplesapi.com.br/v1/vehicle/plate',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({plate:placa}),signal:controller.signal})}finally{clearTimeout(timer)}
  http=response.status
  payload=await response.json().catch(()=>null)
  if(!response.ok){await finish(response.status===404?'sem_dados':'falha',payload,http,String(payload?.code||'HTTP_ERROR'));return reply({status:response.status===404?'sem_dados':'api_indisponivel',codigo:http},response.status===404?200:502)}
  // PERSISTIR_JSON_ANTES_CADASTRO_V1: evita perder dados cobrados se o cadastro falhar.
  const {data:stored,error:storeError}=await db.rpc('salvar_resposta_consulta_placa',{
    p_id:reservation.id,p_resposta:payload,p_http:http
  })
  if(storeError||!stored){
    console.error('Nao foi possivel persistir resposta',storeError?.code||'nao atualizada')
    return reply({status:'erro_armazenamento',mensagem:'Resposta nao confirmada no banco. Nao consulte novamente.'},500)
  }
  const info=payload?.vehicle_info
  if(!info||!info.brand||!info.model){await finish('sem_dados',payload,http,'MARCA_OU_MODELO_AUSENTE');return reply({status:'sem_dados'})}
  const type=String(info.vehicle_type||'').toUpperCase()
  const preferred=/MOTO|CICLOMOTOR/.test(type)?'motocicletas':/CAMINH/.test(type)?'caminhoes':/ONIBUS|Ãƒâ€NIBUS/.test(type)?'onibus':'automoveis'
  const {data:allowed,error:categoryError}=await db.from('oficina_categorias').select('categoria_id').eq('oficina_id',oficina)
  if(categoryError){await finish('falha',payload,http,'ERRO_CATEGORIAS');return reply({status:'erro_categorias'},500)}
  const ids=(allowed||[]).map((x:{categoria_id:string})=>x.categoria_id)
  const category=ids.includes(preferred)?preferred:(ids.length===1?ids[0]:null)
  if(!category){await finish('sem_dados',payload,http,'CATEGORIA_NAO_HABILITADA');return reply({status:'categoria_indefinida'})}
  const record={oficina_id:oficina,categoria_id:category,placa,marca:String(info.brand),modelo:String(info.model),ano_fabricacao:numberOrNull(info.year),ano_modelo:numberOrNull(info.model_year),cor:info.color||null,combustivel:info.fuel||null,origem:'simples_api',dados_api:payload}
  const {data:created,error:insertError}=await db.from('veiculos').insert(record).select('*').single()
  if(insertError){await finish('falha',payload,http,`CADASTRO_${insertError.code||'ERRO'}`);return reply({status:'erro_cadastro',codigo:insertError.code},500)}
  await finish('concluida',payload,http)
  return reply({status:'api',veiculo:created})
 }catch(error){await finish('falha',payload,http,error instanceof Error?error.name:'ERRO_DESCONHECIDO');return reply({status:'api_indisponivel'},502)}
})
