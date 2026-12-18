"""Build an empty local schema from read-only system metadata, never row data."""
import json
from pathlib import Path

root = Path('outputs/b3-security-20261028')
structure = json.loads((root/'structure-raw.json').read_text(encoding='utf-8'))[0]['structure']
# Database metadata transports may round JSON bigint numbers. Export sequence
# limits as text, and retain Python's exact integers when generating DDL.
structure['sequences'] = json.loads((root/'sequence-metadata.json').read_text(encoding='utf-8'))
audit = json.loads((root/'live-audit-before.json').read_text(encoding='utf-8'))
generated = {(r['table_name'],r['column_name']):r for r in json.loads((root/'generated-column-metadata.json').read_text(encoding='utf-8'))}
def ident(name):
    return '"'+name.replace('"','""')+'"'
def table(name): return 'public.'+ident(name)
def role(name): return 'public' if name == 'public' else ident(name)

sql = ["do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon; create role authenticated; create role service_role bypassrls; end if; end $$;",
       "create schema auth; create table auth.users(id uuid primary key);",
       "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;",
       "create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role',true),'') $$;",
       "grant usage on schema public,auth to anon,authenticated,service_role; revoke create on schema public from public;"]
for sequence in structure['sequences']:
    sql.append(f"create sequence {table(sequence['name'])} as {sequence['type']} start {sequence['start']} increment {sequence['increment']} minvalue {sequence['min']} maxvalue {sequence['max']} cache {sequence['cache']};")
for relation in structure['tables']:
    columns = []
    for c in relation['columns']:
        special = generated.get((relation['name'],c['name']),{})
        expression = (' generated always as ('+c['default']+') stored') if special.get('generated') else (' default '+c['default'] if c['default'] else '')
        if special.get('identity'): expression = ' generated '+('always' if special['identity']=='a' else 'by default')+' as identity'
        columns.append(ident(c['name'])+' '+c['type']+expression+(' not null' if c['notnull'] else ''))
    sql.append(f"create table {table(relation['name'])} ("+',\n'.join(columns)+');')
for relation in structure['tables']:
    for constraint in relation['constraints']:
        if constraint['type'] not in ('f','t'): sql.append(f"alter table {table(relation['name'])} add constraint {ident(constraint['name'])} {constraint['definition']};")
for index in json.loads((root/'index-metadata.json').read_text(encoding='utf-8')):
    sql.append(index['definition']+';')
for function in audit['functions']: sql.append(function['definition']+';')
for relation in structure['tables']:
    for constraint in relation['constraints']:
        if constraint['type'] == 'f': sql.append(f"alter table {table(relation['name'])} add constraint {ident(constraint['name'])} {constraint['definition']};")
    if relation['rls']: sql.append(f"alter table {table(relation['name'])} enable row level security;")
for view in structure['views']:
    options = ' with ('+','.join(view['options'])+')' if view['options'] else ''
    sql.append(f"create view {table(view['name'])}{options} as {view['definition']};")
for trigger in json.loads((root/'trigger-metadata.json').read_text(encoding='utf-8')):
    sql.append(trigger['definition']+';')
for policy in structure['policies']:
    command = {'r':'select','a':'insert','w':'update','d':'delete','*':'all'}[policy['command']]
    sql.append(f"create policy {ident(policy['name'])} on {table(policy['table'])} for {command} to "+','.join(role(r) for r in policy['roles'])+(' using ('+policy['using']+')' if policy['using'] else '')+(' with check ('+policy['check']+')' if policy['check'] else '')+';')
# Reproduce the three relevant role ACLs rather than granting all on every table.
import re
privileges={'a':'INSERT','r':'SELECT','w':'UPDATE','d':'DELETE','D':'TRUNCATE','x':'REFERENCES','t':'TRIGGER','m':'MAINTAIN'}
for relation in audit['acl']:
    for name, letters in re.findall(r'(?:\{|,)"?([^=,]*)=([A-Za-z*]+)/',relation['acl'] or ''):
        grantee=name.strip('"') or 'public'
        if grantee not in ['public','anon','authenticated','service_role']: continue
        permissions=','.join(privileges[p] for p in letters if p!='*')
        if permissions: sql.append(f"grant {permissions} on table {table(relation['object'])} to {role(grantee)};")
for function in audit['functions']:
    signature=table(function['name'])+'('+function['signature']+')'
    sql.append(f'revoke all on function {signature} from public,anon,authenticated,service_role;')
    for name,key in [('anon','anon_execute'),('authenticated','authenticated_execute'),('service_role','service_execute')]:
        if function[key]: sql.append(f'grant execute on function {signature} to {role(name)};')
(root/'isolated-schema.sql').write_text('\n'.join(sql),encoding='utf-8',newline='\n')
print(f"Prepared empty schema: {len(structure['tables'])} tables, {len(structure['views'])} views, {len(audit['functions'])} functions; no production rows")
