begin;

-- Set only in the separately approved migration runner session.
do $$
begin
  if current_setting('baas.phase0a_directory_cutover', true) is distinct from 'approved' then
    raise exception 'Legacy directory cutover requires separate release approval';
  end if;
  if to_regprocedure('public.get_or_create_profile()') is null then
    raise exception 'Apply release 4 before removing legacy directory reads';
  end if;
  if exists (
    select 1 from pg_policies where schemaname = 'public'
      and tablename in ('workers','reviews')
      and (tablename, policyname) not in
        (('workers','Anyone can view verified workers'), ('reviews','Anyone can view worker reviews'))
  ) then
    raise exception 'Review unexpected legacy directory policies before cutover';
  end if;
end;
$$;
drop policy "Anyone can view verified workers" on public.workers;
drop policy "Anyone can view worker reviews" on public.reviews;
revoke all on public.workers, public.reviews from public, anon, authenticated;

-- Table-level revocation does not remove separately granted column privileges.
do $$
declare
  relation record;
begin
  for relation in
    select c.relname, string_agg(quote_ident(a.attname), ', ' order by a.attnum) as columns
    from pg_catalog.pg_attribute a
    join pg_catalog.pg_class c on c.oid = a.attrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname in
      ('workers', 'reviews')
      and a.attnum > 0 and not a.attisdropped and a.attacl is not null
    group by c.relname
  loop
    execute format('revoke all (%s) on public.%I from public, anon, authenticated', relation.columns, relation.relname);
  end loop;
end;
$$;

commit;
