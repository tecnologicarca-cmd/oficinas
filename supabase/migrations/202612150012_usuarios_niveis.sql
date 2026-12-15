-- 202612150012 Usuarios e niveis de acesso
begin;

-- 1) Seguranca: para se existir perfil fora dos 4 niveis
do $$
declare v text;
begin
  select string_agg(distinct coalesce(perfil,'(nulo)'), ', ') into v
  from public.oficina_usuarios
  where perfil is null or perfil not in ('admin','gerente','caixa','mecanico');
  if v is not null then
    raise exception 'Perfis existentes nao mapeados: %. Envie esta mensagem para ajustar a migracao.', v;
  end if;
end $$;

-- 2) Restricao dos niveis (remove restricoes antigas sobre perfil)
do $$
declare c record;
begin
  for c in select con.conname from pg_constraint con
    join pg_class t on t.oid = con.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public' and t.relname = 'oficina_usuarios' and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%perfil%'
  loop
    execute format('alter table public.oficina_usuarios drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.oficina_usuarios
  add constraint oficina_usuarios_perfil_chk check (perfil in ('admin','gerente','caixa','mecanico'));
alter table public.oficina_usuarios add column if not exists nome text;
alter table public.oficina_usuarios add column if not exists criado_em timestamptz not null default now();
create unique index if not exists oficina_usuarios_oficina_usuario_uk on public.oficina_usuarios (oficina_id, usuario_id);

-- 3) Perfil do usuario logado
create or replace function public.meu_perfil(p_oficina uuid)
returns text language sql stable security definer set search_path = public as $$
  select ou.perfil from public.oficina_usuarios ou
  where ou.oficina_id = p_oficina and ou.usuario_id = auth.uid() limit 1
$$;

-- 4) Listar equipe (somente Gerente com acesso total)
create or replace function public.listar_usuarios_oficina(p_oficina uuid)
returns table (vinculo_id uuid, usuario_id uuid, nome text, email text, perfil text, criado_em timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if public.meu_perfil(p_oficina) is distinct from 'admin' then
    raise exception 'sem_permissao';
  end if;
  return query
    select ou.id, ou.usuario_id, coalesce(ou.nome, u.raw_user_meta_data->>'nome'), u.email::text, ou.perfil, ou.criado_em
    from public.oficina_usuarios ou
    left join auth.users u on u.id = ou.usuario_id
    where ou.oficina_id = p_oficina
    order by ou.criado_em;
end $$;

-- 5) Alterar nivel ou remover acesso (protege o ultimo Gerente com acesso total)
create or replace function public.alterar_usuario_oficina(p_vinculo uuid, p_perfil text default null, p_remover boolean default false)
returns void language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v public.oficina_usuarios%rowtype; admins int;
begin
  select * into v from public.oficina_usuarios where id = p_vinculo;
  if not found then raise exception 'vinculo_nao_encontrado'; end if;
  if public.meu_perfil(v.oficina_id) is distinct from 'admin' then raise exception 'sem_permissao'; end if;
  if p_perfil is not null and p_perfil not in ('admin','gerente','caixa','mecanico') then raise exception 'perfil_invalido'; end if;
  if v.perfil = 'admin' and (coalesce(p_remover,false) or (p_perfil is not null and p_perfil <> 'admin')) then
    select count(*) into admins from public.oficina_usuarios where oficina_id = v.oficina_id and perfil = 'admin';
    if admins <= 1 then raise exception 'ultimo_admin'; end if;
  end if;
  if coalesce(p_remover,false) then
    delete from public.oficina_usuarios where id = p_vinculo;
  elsif p_perfil is not null then
    update public.oficina_usuarios set perfil = p_perfil where id = p_vinculo;
  end if;
end $$;

revoke execute on function public.meu_perfil(uuid) from public, anon;
revoke execute on function public.listar_usuarios_oficina(uuid) from public, anon;
revoke execute on function public.alterar_usuario_oficina(uuid, text, boolean) from public, anon;
grant execute on function public.meu_perfil(uuid) to authenticated;
grant execute on function public.listar_usuarios_oficina(uuid) to authenticated;
grant execute on function public.alterar_usuario_oficina(uuid, text, boolean) to authenticated;

commit;

select perfil, count(*) as usuarios from public.oficina_usuarios group by perfil order by perfil;
