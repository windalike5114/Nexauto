"""Keep the deploy root outside the parent Git checkout so CLI root discovery cannot widen it."""
from pathlib import Path
import hashlib
import json
import shutil
root=Path.cwd().resolve()
base=root/'outputs/b3-security-20261028/origin-candidate'
target=Path('C:/Users/Sanli/.codex/tmp/nexauto-origin-release-20261028-2').resolve()
assert target.is_relative_to(Path('C:/Users/Sanli/.codex/tmp').resolve())
target.mkdir(parents=True,exist_ok=False)
manifest=json.loads((base/'manifest.json').read_text(encoding='utf-8'))
released=json.loads((root/'outputs/b3-security-20261028/released-b3-files.json').read_text(encoding='utf-8-sig'))
released_files={}
def collect(rows,prefix=''):
    for row in rows:
        if row['type']=='directory': collect(row.get('children',[]),prefix+row['name']+'/')
        else: released_files[prefix+row['name']]=row.get('uid')
collect(next(row for row in released if row['name']=='src').get('children',[]))
for name in ['middleware.ts','eslint.config.mjs']:
    assert hashlib.sha1((root/name).read_bytes()).hexdigest()==released_files[name]
    manifest['files'].append({'path':name,'sha256':hashlib.sha256((root/name).read_bytes()).hexdigest(),'originOverlay':False,'verifiedAgainstReleasedB3':True})
for row in manifest['files']:
    source=(root/row['path']) if row.get('verifiedAgainstReleasedB3') else base/'source'/row['path']; destination=(target/row['path']).resolve()
    assert destination.is_relative_to(target)
    assert hashlib.sha256(source.read_bytes()).hexdigest()==row['sha256']
    destination.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,destination)
(target/'.vercel').mkdir()
(target/'.vercel/project.json').write_text(json.dumps({'projectId':'prj_XhtfDnaj0DtWZBmWnM1BlzqFcKgz','orgId':'team_QfLZmgxpE1WfMPq3qxg7vjxL','projectName':'nexauto'}),encoding='utf-8')
manifest['isolatedSource']=str(target);manifest['supersedesInvalidCandidates']=['dpl_62z9d2V5dfbNXBeZa4weTvMVxmGH','dpl_Di7xffFdau974CPLV2sNXZpQqrjV']
(base/'isolated-manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
print(json.dumps({'isolatedSource':str(target),'files':len(manifest['files']),'b4Included':False}))
