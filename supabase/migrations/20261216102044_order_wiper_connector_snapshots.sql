begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

-- Only new, server-frozen checkout snapshots are materialised. Historical orders are unchanged.
create function public.materialise_order_wiper_connectors() returns trigger
language plpgsql security invoker set search_path='' as $$
declare snapshot jsonb; position text; state text; driver text; passenger text; rear text;
begin
  snapshot:=new.product_snapshot->'wiper_connectors';
  if snapshot->>'version' is distinct from '1' then return new; end if;
  position:=snapshot->>'position'; state:=snapshot->>'status';
  if position is null or position not in ('front_pair','front_single','rear')
    or state is null or state not in ('selected','pending','issue') then
    raise exception 'WIPER_CONNECTOR_SNAPSHOT_INVALID';
  end if;
  if (position='rear' and new.sku !~ '^WPR[1-9][0-9]?$')
    or (position='front_single' and new.sku !~ '^WPFP00(0[1-9]|[1-9][0-9])$')
    or (position='front_pair' and new.sku !~ '^WPFP(0[1-9]|[1-9][0-9])(0[1-9]|[1-9][0-9])$') then
    raise exception 'WIPER_CONNECTOR_PRODUCT_MISMATCH';
  end if;
  if state='selected' then
    driver:=nullif(btrim(snapshot->>'driverConnector'),'');
    passenger:=nullif(btrim(snapshot->>'passengerConnector'),'');
    rear:=nullif(btrim(snapshot->>'rearConnector'),'');
    if (position='rear' and rear is null) or (position<>'rear' and driver is null)
      or (position='front_pair' and passenger is null) then
      raise exception 'WIPER_CONNECTOR_SNAPSHOT_INVALID';
    end if;
  end if;
  insert into public.order_wiper_fulfillment(order_id,order_item_id,vehicle_catalog_application_id,wiper_set_id,
    driver_length_in,passenger_length_in,rear_length_in,driver_connector,passenger_connector,rear_connector,connector_status)
  values(new.order_id,new.id,new.vehicle_catalog_application_id,new.wiper_set_id,
    case when position<>'rear' then (snapshot->>'driverLengthIn')::numeric end,
    case when position='front_pair' then (snapshot->>'passengerLengthIn')::numeric end,
    case when position='rear' then (snapshot->>'rearLengthIn')::numeric end,
    case when position<>'rear' then driver end,case when position='front_pair' then passenger end,
    case when position='rear' then rear end,state);
  return new;
end;
$$;

revoke all on function public.materialise_order_wiper_connectors() from public,anon,authenticated;
grant execute on function public.materialise_order_wiper_connectors() to service_role;

create trigger order_item_wiper_connectors after insert on public.order_items
for each row execute function public.materialise_order_wiper_connectors();

commit;
