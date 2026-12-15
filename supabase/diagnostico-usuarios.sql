-- Diagnostico para a etapa de Usuarios e niveis (somente leitura)
select jsonb_pretty(jsonb_build_object(
  'tabelas', (select jsonb_object_agg(table_name, cols) from (
      select table_name, jsonb_agg(column_name||' : '||data_type order by ordinal_position) cols
      from information_schema.columns where table_schema='public' group by table_name) t),
  'funcoes', (select jsonb_agg(p.proname order by p.proname) from pg_proc p
      join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'),
  'enums', (select jsonb_object_agg(t.typname, (select jsonb_agg(e.enumlabel order by e.enumsortorder)
      from pg_enum e where e.enumtypid=t.oid)) from pg_type t
      join pg_namespace n on n.oid=t.typnamespace where n.nspname='public' and t.typtype='e'),
  'politicas', (select jsonb_agg(tablename||' | '||policyname||' | '||cmd order by tablename)
      from pg_policies where schemaname='public')
)) as diagnostico;
