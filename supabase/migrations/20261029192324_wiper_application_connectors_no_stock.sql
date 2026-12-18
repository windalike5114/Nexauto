begin;

alter table public.vehicle_catalog_wiper_fitments
  add column front_connector text,
  add column rear_connector text,
  add constraint vehicle_wiper_fitment_front_connector_valid check
    (front_connector is null or (length(front_connector) between 1 and 120 and front_connector = btrim(front_connector))),
  add constraint vehicle_wiper_fitment_rear_connector_valid check
    (rear_connector is null or (length(rear_connector) between 1 and 120 and rear_connector = btrim(rear_connector)));

comment on column public.vehicle_catalog_wiper_fitments.front_connector is 'Front connector for this application-to-wiper mapping; no stock or independent installation position.';
comment on column public.vehicle_catalog_wiper_fitments.rear_connector is 'Rear connector for this application-to-wiper mapping; no stock or independent installation position.';

-- Only future offer requirements change. Historical holds, movements, stock and orders remain intact.
delete from public.inventory_offer_components where unit_key like 'warehouse:connector:%';

create function public.enforce_blade_inventory_unit() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.unit_key like 'warehouse:%' and new.unit_key !~ '^warehouse:(front|rear)-blade-[1-9][0-9]?$' then
    raise exception 'INVENTORY_BLADE_POLICY';
  end if;
  return new;
end;
$$;

create trigger enforce_blade_inventory_unit before insert or update of unit_key
on public.inventory_units for each row execute function public.enforce_blade_inventory_unit();

create function public.enforce_wiper_blade_component() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare required_keys text[];
begin
  if new.sku ~ '^WPFP[0-9]{4}$' then
    required_keys := array['warehouse:front-blade-' || substring(new.sku,5,2)::integer::text,
      'warehouse:front-blade-' || substring(new.sku,7,2)::integer::text];
  elsif new.sku ~ '^WPR[0-9]{1,2}$' then
    required_keys := array['warehouse:rear-blade-' || substring(new.sku,4)::integer::text];
  else return new;
  end if;
  if not new.unit_key = any(required_keys) then raise exception 'INVENTORY_BLADE_POLICY'; end if;
  return new;
end;
$$;

create trigger enforce_wiper_blade_component before insert or update
on public.inventory_offer_components for each row execute function public.enforce_wiper_blade_component();

revoke all on function public.enforce_blade_inventory_unit() from public, anon, authenticated;
revoke all on function public.enforce_wiper_blade_component() from public, anon, authenticated;
grant execute on function public.enforce_blade_inventory_unit() to service_role;
grant execute on function public.enforce_wiper_blade_component() to service_role;

commit;
