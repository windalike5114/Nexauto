-- Library membership is independent of identity, publication and fitment status.
set lock_timeout = '3s';

create table public.vehicle_catalog_libraries (
  library_id text primary key,
  name text not null,
  description text not null
);
alter table public.vehicle_catalog_libraries enable row level security;
revoke all on public.vehicle_catalog_libraries from public, anon, authenticated;
grant select on public.vehicle_catalog_libraries to service_role;
create policy vehicle_catalog_libraries_server_read
  on public.vehicle_catalog_libraries for select to service_role using (true);

insert into public.vehicle_catalog_libraries(library_id, name, description) values
  ('standard', 'Standard vehicle library', 'Vehicles available in storefront vehicle search'),
  ('large_vehicles', 'Large vehicle library', 'User-selected bus and truck models; maintained separately from storefront search');

alter table public.vehicle_catalog_models
  add column library_id text not null default 'standard'
  references public.vehicle_catalog_libraries(library_id) on delete restrict;
create index vehicle_catalog_models_library_make_idx
  on public.vehicle_catalog_models(library_id, make_id, model_id);

create or replace view public.vehicle_catalog_search with (security_invoker = true) as
 SELECT ay.model_year,
    mk.make_id,
    mk.name AS make_name,
    md.model_id,
    md.name AS model_name,
    va.application_id,
    sr.series_id,
    COALESCE(sr.display_name, ''::text) AS series_name,
    pt.powertrain_id,
    pt.display_name AS engine_name,
    vr.variant_id,
    vr.display_name AS variant_name,
    vr.body_style,
    vr.drive_type,
    vr.vehicle_class
   FROM ((((((vehicle_catalog_application_years ay
     JOIN vehicle_catalog_applications va ON (((va.application_id = ay.application_id) AND (va.status = 'active'::text))))
     JOIN vehicle_catalog_models md ON (((md.model_id = va.model_id) AND (md.status = 'active'::text) AND (md.library_id = 'standard'::text))))
     JOIN vehicle_catalog_makes mk ON (((mk.make_id = md.make_id) AND (mk.status = 'active'::text))))
     LEFT JOIN vehicle_catalog_series sr ON (((sr.series_id = va.series_id) AND (sr.status = 'active'::text))))
     JOIN vehicle_catalog_powertrains pt ON ((pt.powertrain_id = va.powertrain_id)))
     JOIN vehicle_catalog_variants vr ON ((vr.variant_id = va.variant_id)));

create or replace view public.vehicle_catalog_model_years with (security_invoker = true) as
 SELECT DISTINCT mk.make_id,
    mk.name AS make_name,
    md.model_id,
    md.name AS model_name,
    ay.model_year
   FROM (((vehicle_catalog_application_years ay
     JOIN vehicle_catalog_applications va ON (((va.application_id = ay.application_id) AND (va.status = 'active'::text))))
     JOIN vehicle_catalog_models md ON (((md.model_id = va.model_id) AND (md.status = 'active'::text) AND (md.library_id = 'standard'::text))))
     JOIN vehicle_catalog_makes mk ON (((mk.make_id = md.make_id) AND (mk.status = 'active'::text))));

create or replace view public.vehicle_catalog_index with (security_invoker = true) as
 SELECT mk.make_id,
    mk.name AS make_name,
    md.model_id,
    md.name AS model_name,
    array_agg(DISTINCT ay.model_year ORDER BY ay.model_year DESC) AS years
   FROM (((vehicle_catalog_application_years ay
     JOIN vehicle_catalog_applications va ON (((va.application_id = ay.application_id) AND (va.status = 'active'::text))))
     JOIN vehicle_catalog_models md ON (((md.model_id = va.model_id) AND (md.status = 'active'::text) AND (md.library_id = 'standard'::text))))
     JOIN vehicle_catalog_makes mk ON (((mk.make_id = md.make_id) AND (mk.status = 'active'::text))))
  GROUP BY mk.make_id, mk.name, md.model_id, md.name;

-- These maintenance views include every application, including inactive rows.
-- Existing application IDs, years, evidence and fitments stay in their source tables.
create view public.large_vehicle_models with (security_invoker = true) as
select m.model_id, m.make_id, k.name as make_name, m.name as model_name,
  m.normalized_name, m.status, m.library_id
from public.vehicle_catalog_models m
join public.vehicle_catalog_makes k on k.make_id = m.make_id
where m.library_id = 'large_vehicles';

create view public.large_vehicle_applications with (security_invoker = true) as
select a.*, m.make_id, m.make_name, m.model_name,
  s.display_name as series_name, p.display_name as engine_name,
  v.display_name as variant_name, v.body_style, v.drive_type, v.vehicle_class, v.gross_weight_ton
from public.vehicle_catalog_applications a
join public.large_vehicle_models m on m.model_id = a.model_id
left join public.vehicle_catalog_series s on s.series_id = a.series_id
join public.vehicle_catalog_powertrains p on p.powertrain_id = a.powertrain_id
join public.vehicle_catalog_variants v on v.variant_id = a.variant_id;

create view public.large_vehicle_application_years with (security_invoker = true) as
select y.application_id, y.model_year
from public.vehicle_catalog_application_years y
join public.large_vehicle_applications a on a.application_id = y.application_id;

revoke all on public.large_vehicle_models, public.large_vehicle_applications,
  public.large_vehicle_application_years from public, anon, authenticated;
grant select on public.large_vehicle_models, public.large_vehicle_applications,
  public.large_vehicle_application_years to service_role;

comment on column public.vehicle_catalog_models.library_id is
  'Model-level library membership inherited by every current and future application. Does not change vehicle identity or fitment status.';
notify pgrst, 'reload schema';
