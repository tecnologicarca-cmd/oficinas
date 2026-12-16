-- 202612150014 Mecanico cria orcamento com precos da tabela; consulta de placa para a equipe
begin;

-- 1) Tabela de precos (somente leitura direta; gravacao pelas funcoes)
create table if not exists public.catalogo_itens (
  id uuid primary key default gen_random_uuid(),
  oficina_id uuid not null references public.oficinas(id) on delete cascade,
  tipo text not null check (tipo in ('servico','peca')),
  descricao text not null check (length(btrim(descricao)) > 0),
  valor_unitario numeric(12,2) not null check (valor_unitario >= 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create unique index if not exists catalogo_itens_uk on public.catalogo_itens (oficina_id, tipo, (lower(btrim(descricao))));
alter table public.catalogo_itens enable row level security;
revoke all on public.catalogo_itens from anon, authenticated;
grant select on public.catalogo_itens to authenticated;
drop policy if exists "Equipe le precos" on public.catalogo_itens;
create policy "Equipe le precos" on public.catalogo_itens for select to authenticated
  using (public.meu_perfil(oficina_id) is not null);

insert into public.catalogo_itens(oficina_id,tipo,descricao,valor_unitario)
select distinct on (i.oficina_id, i.tipo, lower(btrim(i.descricao)))
       i.oficina_id, i.tipo, btrim(i.descricao), i.valor_unitario
from public.orcamento_itens i
join public.orcamentos o on o.id = i.orcamento_id
order by i.oficina_id, i.tipo, lower(btrim(i.descricao)), o.atualizado_em desc
on conflict do nothing;

-- 2) Leitura de orcamentos e itens: toda a equipe
drop policy if exists "Equipe comercial le orcamentos" on public.orcamentos;
drop policy if exists "Equipe le orcamentos" on public.orcamentos;
create policy "Equipe le orcamentos" on public.orcamentos for select to authenticated
  using (public.meu_perfil(oficina_id) is not null);
drop policy if exists "Equipe comercial le itens" on public.orcamento_itens;
drop policy if exists "Equipe le itens" on public.orcamento_itens;
create policy "Equipe le itens" on public.orcamento_itens for select to authenticated
  using (public.meu_perfil(oficina_id) is not null);

-- 3) Salvar orcamento: mecanico usa os precos da tabela e nao altera valores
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
  v_perfil text;
  v_numero integer;
  v_status text;
begin
  v_perfil := coalesce(public.meu_perfil(v_oficina),'');
  if v_user is null or v_oficina is null or v_perfil not in ('admin','gerente','caixa','mecanico') then
    raise exception 'Sem permissao para esta oficina.';
  end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens)=0 then
    raise exception 'Inclua ao menos um servico ou peca.';
  end if;
  if v_placa is null and v_modelo is null then
    raise exception 'Informe a placa ou o modelo da moto.';
  end if;
  if v_perfil = 'mecanico' and exists (
       select 1 from jsonb_array_elements(p_itens) as x(i)
       where not exists (select 1 from public.catalogo_itens c
                         where c.oficina_id=v_oficina and c.ativo and c.tipo=x.i->>'tipo'
                           and lower(btrim(c.descricao))=lower(btrim(x.i->>'descricao')))) then
    raise exception 'Item sem preco na tabela de precos. Peca a um Gerente para cadastrar o item.';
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
      and (v_perfil <> 'mecanico' or (status='rascunho' and criado_por=v_user))
    returning numero,status into v_numero,v_status;
    if not found then raise exception 'Orcamento nao encontrado, entregue, recusado ou sem permissao para editar.'; end if;
    delete from public.orcamento_itens where orcamento_id=v_id;
  end if;

  insert into public.orcamento_itens(orcamento_id,oficina_id,tipo,descricao,quantidade,valor_unitario,ordem)
  select v_id,v_oficina,t.x->>'tipo',btrim(t.x->>'descricao'),(t.x->>'quantidade')::numeric,
         case when v_perfil='mecanico'
              then (select c.valor_unitario from public.catalogo_itens c
                    where c.oficina_id=v_oficina and c.ativo and c.tipo=t.x->>'tipo'
                      and lower(btrim(c.descricao))=lower(btrim(t.x->>'descricao')) limit 1)
              else (t.x->>'valor_unitario')::numeric end,
         t.ord::integer
  from jsonb_array_elements(p_itens) with ordinality as t(x,ord);

  if v_perfil in ('admin','gerente') then
    insert into public.catalogo_itens(oficina_id,tipo,descricao,valor_unitario)
    select distinct on (t.x->>'tipo', lower(btrim(t.x->>'descricao')))
           v_oficina, t.x->>'tipo', btrim(t.x->>'descricao'), (t.x->>'valor_unitario')::numeric
    from jsonb_array_elements(p_itens) as t(x)
    order by t.x->>'tipo', lower(btrim(t.x->>'descricao'))
    on conflict (oficina_id, tipo, (lower(btrim(descricao))))
    do update set valor_unitario = excluded.valor_unitario, ativo = true;
  elsif v_perfil = 'caixa' then
    insert into public.catalogo_itens(oficina_id,tipo,descricao,valor_unitario)
    select distinct on (t.x->>'tipo', lower(btrim(t.x->>'descricao')))
           v_oficina, t.x->>'tipo', btrim(t.x->>'descricao'), (t.x->>'valor_unitario')::numeric
    from jsonb_array_elements(p_itens) as t(x)
    order by t.x->>'tipo', lower(btrim(t.x->>'descricao'))
    on conflict (oficina_id, tipo, (lower(btrim(descricao)))) do nothing;
  end if;

  update public.orcamentos set
    total_servicos=coalesce((select sum(i.total) from public.orcamento_itens i where i.orcamento_id=v_id and i.tipo='servico'),0),
    total_pecas=coalesce((select sum(i.total) from public.orcamento_itens i where i.orcamento_id=v_id and i.tipo='peca'),0)
  where id=v_id;

  return jsonb_build_object('id',v_id,'numero',v_numero,'status',v_status);
end;
$$;

-- 4) Enviar ao cliente: toda a equipe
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
  where o.id=p_id and public.meu_perfil(o.oficina_id) is not null;
  if not found then raise exception 'Orcamento nao encontrado.'; end if;
end;
$$;

-- 5) Situacao: mecanico autoriza, recusa e acompanha; entrega e retirada ficam com a equipe do balcao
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

  if v_perfil = 'mecanico' and p_status in ('aguardando_retirada','entregue') then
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

-- 6) Consulta de placa nova: toda a equipe (limites diarios continuam)
create or replace function public.reservar_consulta_placa(p_oficina uuid, p_placa text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_user uuid := auth.uid(); v_id uuid; v_count integer; v_global integer;
begin
  if v_user is null or public.meu_perfil(p_oficina) is null then
    return jsonb_build_object('status','negado');
  end if;
  if p_placa !~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$' then return jsonb_build_object('status','placa_invalida'); end if;
  perform pg_advisory_xact_lock(714247);
  if exists(select 1 from public.veiculos where oficina_id=p_oficina and placa=p_placa) then return jsonb_build_object('status','ja_existe'); end if;
  if exists(select 1 from public.consultas_placas where oficina_id=p_oficina and placa=p_placa) then return jsonb_build_object('status','ja_consultada'); end if;
  select count(*) into v_count from public.consultas_placas where oficina_id=p_oficina and criado_em>=date_trunc('day',now());
  select count(*) into v_global from public.consultas_placas where criado_em>=date_trunc('day',now());
  if v_count>=10 or v_global>=20 then return jsonb_build_object('status','limite_diario'); end if;
  insert into public.consultas_placas(oficina_id,placa,usuario_id) values(p_oficina,p_placa,v_user) returning id into v_id;
  return jsonb_build_object('status','reservada','id',v_id);
end;
$$;

-- 7) Cadastro automatico de veiculo: toda a equipe (edicao continua com Administrador e Gerente)
drop policy if exists "Admins cadastram veiculos" on public.veiculos;
drop policy if exists "Gerentes cadastram veiculos" on public.veiculos;
drop policy if exists "Equipe cadastra veiculos" on public.veiculos;
create policy "Equipe cadastra veiculos" on public.veiculos for insert to authenticated
  with check (public.meu_perfil(oficina_id) is not null
              and exists (select 1 from public.oficina_categorias oc
                          where oc.oficina_id=veiculos.oficina_id and oc.categoria_id=veiculos.categoria_id));

revoke all on function public.salvar_orcamento(jsonb,jsonb) from public, anon;
revoke all on function public.marcar_orcamento_enviado(uuid,text,text) from public, anon;
revoke all on function public.alterar_status_orcamento(uuid,text) from public, anon;
revoke all on function public.reservar_consulta_placa(uuid,text) from public, anon;
grant execute on function public.salvar_orcamento(jsonb,jsonb) to authenticated;
grant execute on function public.marcar_orcamento_enviado(uuid,text,text) to authenticated;
grant execute on function public.alterar_status_orcamento(uuid,text) to authenticated;
grant execute on function public.reservar_consulta_placa(uuid,text) to authenticated;

notify pgrst, 'reload schema';
commit;

select (select count(*) from public.catalogo_itens) as itens_na_tabela_de_precos,
       (select string_agg(policyname, ', ' order by policyname) from pg_policies
         where schemaname='public' and tablename in ('orcamentos','orcamento_itens','veiculos')) as regras;
