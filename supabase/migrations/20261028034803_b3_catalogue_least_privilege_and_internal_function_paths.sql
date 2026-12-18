-- B3 incremental hardening. Reviewed against the captured live baseline.
-- Do not bulk replay old migrations or repair their history to apply this file.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

do $check$
declare target text; signature text; expected_body text;
begin
  foreach target in array array['products','product_variants','product_attributes','wiper_sets','wiper_rear_addons','checkout_eligible_product_variants'] loop
    if to_regclass('public.' || target) is null
       or not has_table_privilege('service_role','public.' || target,'SELECT') then
      raise exception 'Required catalogue object/server access missing: %', target;
    end if;
  end loop;
  foreach signature in array array[
    'public.claim_stripe_webhook_event(text,text,text,text,interval)',
    'public.complete_stripe_webhook_event(text,text,uuid,text,boolean)',
    'public.claim_email_event(text,text,text,text,uuid,uuid,interval)'
  ] loop
    if to_regprocedure(signature) is null
       or has_function_privilege('anon',signature,'EXECUTE')
       or has_function_privilege('authenticated',signature,'EXECUTE')
       or not has_function_privilege('service_role',signature,'EXECUTE') then
      raise exception 'Unexpected internal function contract: %', signature;
    end if;
    expected_body := case split_part(signature,'(',1)
      when 'public.claim_stripe_webhook_event' then '842ccd5f6093e3af7914c98801ad2f5a'
      when 'public.complete_stripe_webhook_event' then 'f999e20872368bbdc098d8205a3aab32'
      when 'public.claim_email_event' then '6bf5014ff44e943dc96651193ff1af7d' end;
    if (select md5(prosrc) from pg_proc where oid=to_regprocedure(signature)) is distinct from expected_body then
      raise exception 'Internal function body differs from reviewed baseline: %',signature;
    end if;
  end loop;
end $check$;

-- Clear both relation-level and independent column grants. Preserve service_role.
do $revoke$
declare target text; columns text;
begin
  foreach target in array array['products','product_variants','product_attributes','wiper_sets','wiper_rear_addons','checkout_eligible_product_variants'] loop
    execute format('revoke all privileges on table public.%I from public, anon, authenticated',target);
    select string_agg(quote_ident(attname),',' order by attnum) into columns
      from pg_attribute where attrelid=to_regclass('public.' || target) and attnum>0 and not attisdropped;
    execute format('revoke all privileges (%s) on table public.%I from public, anon, authenticated',columns,target);
  end loop;
end $revoke$;

-- Existing bodies use unqualified public relations. Fix their resolution order
-- without rewriting payment/email behaviour or touching their EXECUTE grants.
alter function public.claim_stripe_webhook_event(text,text,text,text,interval) set search_path=pg_catalog,public,pg_temp;
alter function public.complete_stripe_webhook_event(text,text,uuid,text,boolean) set search_path=pg_catalog,public,pg_temp;
alter function public.claim_email_event(text,text,text,text,uuid,uuid,interval) set search_path=pg_catalog,public,pg_temp;

do $verify$
declare target text; role_name text; privilege text;
begin
  foreach target in array array['products','product_variants','product_attributes','wiper_sets','wiper_rear_addons','checkout_eligible_product_variants'] loop
    foreach role_name in array array['anon','authenticated'] loop
      foreach privilege in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
        if has_table_privilege(role_name,'public.' || target,privilege) then
          raise exception 'Unexpected catalogue privilege: %, %, %',target,role_name,privilege;
        end if;
      end loop;
      foreach privilege in array array['SELECT','INSERT','UPDATE','REFERENCES'] loop
        if has_any_column_privilege(role_name,'public.' || target,privilege) then
          raise exception 'Unexpected catalogue column privilege: %, %, %',target,role_name,privilege;
        end if;
      end loop;
    end loop;
    if not has_table_privilege('service_role','public.' || target,'SELECT') then
      raise exception 'Required server read access lost: %',target;
    end if;
  end loop;
end $verify$;
commit;
