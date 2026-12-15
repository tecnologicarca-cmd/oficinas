import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export default function CategoriasOficina({ officeId, isAdmin }) {
  const [options,setOptions]=useState([])
  const [selected,setSelected]=useState([])
  const [saved,setSaved]=useState([])
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  useEffect(()=>{
    if(!officeId)return
    let active=true
    async function load(){
      setLoading(true)
      const [a,b]=await Promise.all([
        supabase.from('categorias_veiculos').select('id,nome').order('ordem'),
        supabase.from('oficina_categorias').select('categoria_id').eq('oficina_id',officeId)
      ])
      if(!active)return
      if(a.error||b.error){setNotice(a.error?.message||b.error?.message);setLoading(false);return}
      const ids=b.data.map(x=>x.categoria_id)
      setOptions(a.data);setSelected(ids);setSaved(ids);setLoading(false)
    }
    load();return()=>{active=false}
  },[officeId])
  async function save(){
    if(!isAdmin||busy)return
    if(!selected.length){setNotice('Selecione pelo menos uma categoria.');return}
    setBusy(true);setNotice('Salvando categorias...')
    const add=selected.filter(x=>!saved.includes(x))
    const remove=saved.filter(x=>!selected.includes(x))
    if(add.length){
      const {error}=await supabase.from('oficina_categorias').insert(add.map(categoria_id=>({oficina_id:officeId,categoria_id})))
      if(error){setNotice(error.message);setBusy(false);return}
    }
    if(remove.length){
      const {error}=await supabase.from('oficina_categorias').delete().eq('oficina_id',officeId).in('categoria_id',remove)
      if(error){setNotice(error.message);setBusy(false);return}
    }
    setSaved([...selected]);setNotice('Categorias salvas com sucesso!');setBusy(false)
  }
  return <section className="card categories-card"><h2>Tipos de veiculos atendidos</h2><p>Selecione todas as categorias atendidas pela oficina. Voce pode alterar depois sem excluir cadastros existentes.</p>{loading?<p>Carregando categorias...</p>:<><div className="categories-grid">{options.map(item=><label key={item.id} className="category-option"><input type="checkbox" checked={selected.includes(item.id)} disabled={!isAdmin||busy} onChange={e=>setSelected(prev=>e.target.checked?[...prev,item.id]:prev.filter(x=>x!==item.id))}/><span>{item.nome}</span></label>)}</div>{isAdmin&&<button type="button" disabled={busy} onClick={save}>{busy?'Salvando...':'Salvar categorias'}</button>}</>}<p role="status" className="notice">{notice}</p></section>
}
