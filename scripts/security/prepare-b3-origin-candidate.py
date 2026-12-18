"""Overlay only origin hardening onto the released B3 snapshot, excluding B4."""
from pathlib import Path
import hashlib
import json
import shutil

root=Path.cwd().resolve()
base=root/'outputs/b3-security-20261028/candidate/source'
target=root/'outputs/b3-security-20261028/origin-candidate/source'
manifest=json.loads((base.parent/'manifest.json').read_text(encoding='utf-8'))
target.mkdir(parents=True,exist_ok=False)
overlay={'src/domain/quota/index.ts','src/domain/quota/page-policy.ts','src/interface/fitment/site-origin.ts','src/infrastructure/quota/index.ts','src/infrastructure/di/quota.ts'}
files=[]
for entry in manifest['files']:
    relative=Path(entry['path'])
    original=base/relative
    if hashlib.sha256(original.read_bytes()).hexdigest()!=entry['sha256']:
        raise ValueError('Released B3 snapshot changed')
    source=root/relative if entry['path'] in overlay else original
    destination=target/relative
    destination.parent.mkdir(parents=True,exist_ok=True)
    shutil.copy2(source,destination)
    files.append({'path':entry['path'],'sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'originOverlay':entry['path'] in overlay})
(target.parent/'manifest.json').write_text(json.dumps({'baseDeployment':'dpl_EwXCs61iDrJJLw48NNWdrAiRxgmE','b4Included':False,'enforcementEnabled':False,'files':files},indent=2),encoding='utf-8')
print(json.dumps({'files':len(files),'overlay':sorted(overlay),'b4Included':False,'uploaded':False}))
