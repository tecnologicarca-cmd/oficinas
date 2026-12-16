-- 202612150013 Seguranca do Mecanico: valores protegidos no banco
begin;

-- 1) Leitura direta de orcamentos e itens: somente admin, gerente e caixa
drop policy if exists "Membros leem orcamentos" on public.orcamentos;
drop policy if exists "Equipe comercial le orcamentos" on public.orcamentos;
create policy "Equipe comercial le orcamentos" on public.orcamentos
  for select to authenticated
  using (public.meu_perfil(oficina_id) in ('admin','gerente','caixa'));

drop policy if exists "Membros leem itens de orcamento" on public.orcamento_itens;
drop policy if exists "Equipe comercial le itens" on public.orcamento_itens;
create policy "Equipe comercial le itens" on public.orcamento_itens
  for select to authenticated
  using (public.meu_perfil(oficina_id) in ('admin','gerente','caixa'));

-- 2) Salvar orcamento: mecanico bloqueado
create or replace function public.salvar_orcamento(p_orcamento jsonb, p_itens jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_oficina uuid := nullif(p_orcamento->>'oficina_id','')::uuid;
  v_id uuid := nullif(p_orcamento->>'id','')::uuid;
  v_veiculo uuid := nullif(p_orcamento->>'veiculo_id','')::uuid;
  v_placa text := nullif(upper(regexp_replace(coalesce(p_orcamento->>'placa',''),'[^A-Za-z0-9]','','g')),'');
  v_marca text := nullif(trim(coalesce(p_orcamento->>'marca','')),'');
  v_modelo text := nullif(trim(coalesce(p_orcamento->>'modelo','')),'');
  v_ano_fab integer := nullif(trim(coalesce(p_orcamento->>'ano_fabricacao','')),'')::integer;
  v_ano_mod integer := nullif(trim(coalesce(p_orcamento->>'ano_modelo','')),'')::integer;
  v_cliente text := nullif(trim(coalesce(p_orcamento->>'cliente_nome','')),'');
  v_tel text := nullif(regexp_replace(coalesce(p_orcamento->>'cliente_telefone',''),'[^0-9]','','g'),'');
  v_obs text := nullif(trim(coalesce(p_orcamento->>'observacoes','')),'');
  v_numero integer;
  v_status text;
begin
  if v_user is null or v_oficina is null
     or coalesce(public.meu_perfil(v_oficina),'') not in ('admin','gerente','caixa') then
    raise exception 'Sem permissao para esta oficina.';
  end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens)=0 then
    raise exception 'Inclua ao menos um servico ou peca.';
  end if;
  if v_placa is null and v_modelo is null then
    raise exception 'Informe a placa ou o modelo da moto.';
  end if;
  if v_veiculo is not null and not exists (select 1 from public.veiculos where id=v_veiculo and oficina_id=v_oficina) then
    v_veiculo := null;
  end if;

  if v_id is null then
    perform pg_advisory_xact_lock(hashtext('orcamento:' || v_oficina::text));
    select coalesce(max(numero),0)+1 into v_numero from public.orcamentos where oficina_id=v_oficina;
    insert into public.orcamentos(oficina_id,numero,veiculo_id,placa,marca,modelo,ano_fabricacao,ano_modelo,cliente_nome,cliente_telefone,observacoes,criado_por)
    values (v_oficina,v_numero,v_veiculo,v_placa,v_marca,v_modelo,v_ano_fab,v_ano_mod,v_cliente,v_tel,v_obs,v_user)
    returning id,status into v_id,v_status;
  else
    update public.orcamentos set veiculo_id=v_veiculo,placa=v_placa,marca=v_marca,modelo=v_modelo,ano_fabricacao=v_ano_fab,ano_modelo=v_ano_mod,
      cliente_nome=v_cliente,cliente_telefone=v_tel,observacoes=v_obs,atualizado_em=now()
    where id=v_id and oficina_id=v_oficina and status not in ('entregue','recusado')
    returning numero,status into v_numero,v_status;
    if not found then raise exception 'Orcamento nao encontrado, entregue ou recusado.'; end if;
    delete from public.orcamento_itens where orcamento_id=v_id;
  end if;

  insert into public.orcamento_itens(orcamento_id,oficina_id,tipo,descricao,quantidade,valor_unitario,ordem)
  select v_id,v_oficina,t.x->>'tipo',trim(t.x->>'descricao'),(t.x->>'quantidade')::numeric,(t.x->>'valor_unitario')::numeric,t.ord::integer
  from jsonb_array_elements(p_itens) with ordinality as t(x,ord);

  update public.orcamentos set
    total_servicos=coalesce((select sum(i.total) from public.orcamento_itens i where i.orcamento_id=v_id and i.tipo='servico'),0),
    total_pecas=coalesce((select sum(i.total) from public.orcamento_itens i where i.orcamento_id=v_id and i.tipo='peca'),0)
  where id=v_id;

  return jsonb_build_object('id',v_id,'numero',v_numero,'status',v_status);
end;
$$;

-- 3) Marcar como enviado: mecanico bloqueado
create or replace function public.marcar_orcamento_enviado(p_id uuid, p_nome text, p_telefone text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tel text := regexp_replace(coalesce(p_telefone,''),'[^0-9]','','g');
begin
  if auth.uid() is null then raise exception 'Sem permissao.'; end if;
  if coalesce(trim(p_nome),'')='' or length(v_tel) not in (10,11) then
    raise exception 'Informe nome e telefone com DDD.';
  end if;
  update public.orcamentos o set cliente_nome=trim(p_nome),cliente_telefone=v_tel,
    status=case when o.status='rascunho' then 'aguardando_autorizacao' else o.status end,
    status_em=case when o.status='rascunho' then now() else o.status_em end,
    enviado_em=now(),atualizado_em=now()
  where o.id=p_id and coalesce(public.meu_perfil(o.oficina_id),'') in ('admin','gerente','caixa');
  if not found then raise exception 'Orcamento nao encontrado.'; end if;
end;
$$;

-- 4) Mudar situacao: mecanico so entre em_servico, aguardando_pecas e pronto
create or replace function public.alterar_status_orcamento(p_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_atual text;
  v_oficina uuid;
  v_os integer;
  v_ok boolean;
  v_perfil text;
begin
  select o.status,o.oficina_id,o.numero_os into v_atual,v_oficina,v_os
  from public.orcamentos o
  where o.id=p_id and public.meu_perfil(o.oficina_id) is not null
  for update;
  if not found then raise exception 'Orcamento nao encontrado.'; end if;
  v_perfil := public.meu_perfil(v_oficina);

  v_ok := (v_atual,p_status) in (
    ('rascunho','em_servico'),('rascunho','recusado'),('rascunho','aguardando_autorizacao'),
    ('aguardando_autorizacao','em_servico'),('aguardando_autorizacao','recusado'),
    ('em_servico','aguardando_pecas'),('em_servico','pronto'),
    ('aguardando_pecas','em_servico'),('aguardando_pecas','pronto'),
    ('pronto','aguardando_retirada'),('pronto','entregue'),('pronto','em_servico'),
    ('aguardando_retirada','entregue'),
    ('recusado','rascunho'));
  if not v_ok then raise exception 'Mudanca de situacao nao permitida: % para %', v_atual, p_status; end if;

  if v_perfil = 'mecanico' and not (
       v_atual in ('em_servico','aguardando_pecas','pronto')
       and p_status in ('em_servico','aguardando_pecas','pronto')) then
    raise exception 'Sem permissao para esta mudanca de situacao.';
  end if;

  if p_status='em_servico' and v_os is null then
    perform pg_advisory_xact_lock(hashtext('os:' || v_oficina::text));
    select coalesce(max(numero_os),0)+1 into v_os from public.orcamentos where oficina_id=v_oficina;
    update public.orcamentos set numero_os=v_os, os_aberta_em=now() where id=p_id;
  end if;

  update public.orcamentos set status=p_status, status_em=now(), atualizado_em=now(),
    entregue_em=case when p_status='entregue' then now() else entregue_em end
  where id=p_id;

  return jsonb_build_object('status',p_status,'numero_os',v_os);
end;
$$;

-- 5) Lista de OS para o mecanico, sem nenhum valor
create or replace function public.listar_os_mecanico(p_oficina uuid)
returns table (id uuid, numero integer, numero_os integer, placa text, marca text, modelo text,
               cliente_nome text, status text, criado_em timestamptz)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
begin
  if public.meu_perfil(p_oficina) is null then
    raise exception 'sem_permissao';
  end if;
  return query
    select o.id, o.numero, o.numero_os, o.placa, o.marca, o.modelo, o.cliente_nome, o.status, o.criado_em
    from public.orcamentos o
    where o.oficina_id = p_oficina
      and o.status in ('em_servico','aguardando_pecas','pronto','aguardando_retirada')
    order by o.criado_em desc
    limit 100;
end;
$$;

-- 6) Uma OS para o mecanico: servicos e pecas sem valor unitario, total ou margem
create or replace function public.obter_os_mecanico(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_os public.orcamentos%rowtype;
  v_itens jsonb;
begin
  select * into v_os from public.orcamentos
  where id = p_id
    and status in ('em_servico','aguardando_pecas','pronto','aguardando_retirada','entregue')
    and public.meu_perfil(oficina_id) is not null;
  if not found then raise exception 'os_nao_encontrada'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id',i.id,'tipo',i.tipo,'descricao',i.descricao,'quantidade',i.quantidade,'ordem',i.ordem
         ) order by i.ordem), '[]'::jsonb)
    into v_itens
  from public.orcamento_itens i where i.orcamento_id = p_id;

  return jsonb_build_object(
    'id',v_os.id,'oficina_id',v_os.oficina_id,'numero',v_os.numero,'numero_os',v_os.numero_os,
    'status',v_os.status,'veiculo_id',v_os.veiculo_id,'placa',v_os.placa,'marca',v_os.marca,
    'modelo',v_os.modelo,'ano_fabricacao',v_os.ano_fabricacao,'ano_modelo',v_os.ano_modelo,
    'observacoes',v_os.observacoes,'itens',v_itens);
end;
$$;

revoke all on function public.salvar_orcamento(jsonb,jsonb) from public, anon;
revoke all on function public.marcar_orcamento_enviado(uuid,text,text) from public, anon;
revoke all on function public.alterar_status_orcamento(uuid,text) from public, anon;
revoke all on function public.listar_os_mecanico(uuid) from public, anon;
revoke all on function public.obter_os_mecanico(uuid) from public, anon;
grant execute on function public.salvar_orcamento(jsonb,jsonb) to authenticated;
grant execute on function public.marcar_orcamento_enviado(uuid,text,text) to authenticated;
grant execute on function public.alterar_status_orcamento(uuid,text) to authenticated;
grant execute on function public.listar_os_mecanico(uuid) to authenticated;
grant execute on function public.obter_os_mecanico(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;

select tablename, policyname from pg_policies
where schemaname='public' and tablename in ('orcamentos','orcamento_itens')
order by tablename, policyname;
