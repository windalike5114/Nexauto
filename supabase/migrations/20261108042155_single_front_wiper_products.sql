begin;
set local lock_timeout='5s';

alter table public.wiper_sets alter column passenger_length_in drop not null;
alter table public.wiper_sets drop constraint if exists wiper_sets_type_check;
alter table public.wiper_sets add constraint wiper_sets_type_check
  check(set_type in ('front_pair','front_rear_set','front_single'));
alter table public.wiper_sets add constraint wiper_sets_front_shape_check check (
  (set_type='front_single' and passenger_length_in is null and rear_length_in is null
    and sku='WPFP00'||lpad(driver_length_in::integer::text,2,'0'))
  or (set_type<>'front_single' and passenger_length_in is not null)
);
alter table public.vehicle_catalog_wiper_fitments add column front_blade_count smallint
  check(front_blade_count in (1,2));
comment on column public.vehicle_catalog_wiper_fitments.front_blade_count is
  'Verified number of front blades. NULL means unknown; a missing passenger length never establishes a single front wiper.';

create function public.validate_single_front_fitment() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.front_blade_count=1 and (
    not exists(select 1 from public.wiper_configuration_blades where wiper_configuration_id=new.wiper_configuration_id and position='driver')
    or exists(select 1 from public.wiper_configuration_blades where wiper_configuration_id=new.wiper_configuration_id and position='passenger')
  ) then raise exception 'SINGLE_FRONT_CONFIGURATION'; end if;
  return new;
end $$;
create trigger validate_single_front_fitment before insert or update on public.vehicle_catalog_wiper_fitments
  for each row execute function public.validate_single_front_fitment();
revoke all on function public.validate_single_front_fitment() from public,anon,authenticated;
grant execute on function public.validate_single_front_fitment() to service_role;

create or replace function public.configure_inventory_offer(p_sku text,p_components jsonb,p_actor uuid)
returns void language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare r record; required jsonb;
begin
  if p_actor is null or jsonb_typeof(p_components) is distinct from 'array'
    or jsonb_array_length(p_components) not between 1 and 8 then raise exception 'INVENTORY_INPUT'; end if;
  if not exists(select 1 from public.wiper_sets where
    (set_type='front_single' and sku=p_sku and p_sku='WPFP00'||lpad(driver_length_in::integer::text,2,'0'))
    or (set_type='front_pair' and 'WPFP'||lpad(least(driver_length_in,passenger_length_in)::integer::text,2,'0')
      ||lpad(greatest(driver_length_in,passenger_length_in)::integer::text,2,'0')=p_sku))
    and not exists(select 1 from public.wiper_rear_addons where 'WPR'||rear_length_in::integer::text=p_sku)
    then raise exception 'INVENTORY_OFFER'; end if;
  perform pg_advisory_xact_lock(hashtextextended('inventory-offer:'||p_sku,0));
  if exists(select 1 from jsonb_to_recordset(p_components) x(unit_key text,quantity integer)
    where x.quantity is null or x.quantity not between 1 and 100 or x.unit_key is null)
    then raise exception 'INVENTORY_COMPONENT'; end if;
  if p_sku ~ '^WPFP00[1-9][0-9]$' then
    required:=jsonb_build_object('warehouse:front-blade-'||substring(p_sku,7,2)::integer::text,1);
  elsif p_sku ~ '^WPFP[0-9]{4}$' then
    select jsonb_object_agg(unit_key,quantity) into required from
      (select 'warehouse:front-blade-'||length::text unit_key,count(*) quantity
      from unnest(array[substring(p_sku,5,2)::integer,substring(p_sku,7,2)::integer]) length group by length)c;
  else required:=jsonb_build_object('warehouse:rear-blade-'||substring(p_sku,4)::integer::text,1); end if;
  if exists(select 1 from jsonb_each_text(required) required_ref where
    (select coalesce(sum(x.quantity),0) from jsonb_to_recordset(p_components) x(unit_key text,quantity integer)
      where x.unit_key=required_ref.key)<>required_ref.value::integer)
    or exists(select 1 from jsonb_to_recordset(p_components) x(unit_key text,quantity integer) where not required ? x.unit_key)
    then raise exception 'INVENTORY_BLADE_POLICY'; end if;
  for r in select x.unit_key,sum(x.quantity)::integer quantity
    from jsonb_to_recordset(p_components) x(unit_key text,quantity integer) group by x.unit_key order by x.unit_key loop
    if r.quantity not between 1 and 100 or not exists(select 1 from public.inventory_units where unit_key=r.unit_key and enabled)
      then raise exception 'INVENTORY_COMPONENT'; end if;
  end loop;
  delete from public.inventory_offer_components where sku=p_sku;
  insert into public.inventory_offer_components select p_sku,x.unit_key,sum(x.quantity)::integer
    from jsonb_to_recordset(p_components) x(unit_key text,quantity integer) group by x.unit_key;
end $$;
revoke all on function public.configure_inventory_offer(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.configure_inventory_offer(text,jsonb,uuid) to service_role;
commit;
