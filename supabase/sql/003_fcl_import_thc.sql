begin;

-- Empty port preserves the original, carrier-wide tariff.
alter table public.fcl_thc_rates add column if not exists port text not null default '';
alter table public.fcl_thc_rates drop constraint if exists fcl_thc_rates_pkey;
alter table public.fcl_thc_rates add primary key (carrier, container_type, port);

create or replace function public.can_access_fcl_thc()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from auth.users
    where id = auth.uid() and lower(email) like '%@tfflogistics.com');
$$;
revoke all on function public.can_access_fcl_thc() from public, anon;
grant execute on function public.can_access_fcl_thc() to authenticated;
drop policy if exists tff_thc_access on public.fcl_thc_rates;
create policy tff_thc_access on public.fcl_thc_rates to authenticated
  using ((select public.can_access_fcl_thc()))
  with check ((select public.can_access_fcl_thc()));
notify pgrst, 'reload schema';
commit;
