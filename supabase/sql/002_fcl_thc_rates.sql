create table if not exists public.fcl_thc_rates (
  carrier text not null,
  container_type text not null,
  amount numeric(12,2) not null check (amount >= 0),
  primary key (carrier, container_type)
);
alter table public.fcl_thc_rates enable row level security;
revoke all on public.fcl_thc_rates from public, anon, authenticated;
grant select, insert, update on public.fcl_thc_rates to authenticated;
drop policy if exists tff_thc_access on public.fcl_thc_rates;
create policy tff_thc_access on public.fcl_thc_rates to authenticated
  using ((select public.current_tff_user_id()) is not null)
  with check ((select public.current_tff_user_id()) is not null);
