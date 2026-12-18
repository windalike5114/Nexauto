"""Overlay only operational monitoring onto the SHA-attested B3 production source."""
from pathlib import Path
import hashlib
import json
import shutil

root = Path.cwd().resolve()
out = root / 'outputs/ops-alerts-20261028'
old = json.loads((root / 'outputs/b3-security-20261028/origin-candidate/isolated-manifest.json').read_text(encoding='utf-8'))
base = Path(old['isolatedSource'])
target = Path('C:/Users/Sanli/.codex/tmp/nexauto-ops-release-20261028').resolve()
assert target.is_relative_to(Path('C:/Users/Sanli/.codex/tmp').resolve())
target.mkdir(parents=True, exist_ok=False)
files = {}
for row in old['files']:
    source = base / row['path']
    assert hashlib.sha256(source.read_bytes()).hexdigest() == row['sha256'], row['path']
    files[row['path']] = source
assert len(files) == 826
overlay = ['src/domain/quota/page-policy.ts', 'lib/email/send-email.ts', 'vercel.json', 'src/infrastructure/di/ops.ts', 'app/api/internal/ops/monitor/route.ts']
for directory in ['src/domain/ops', 'src/application/ops', 'src/interface/ops', 'src/infrastructure/ops']:
    overlay.extend(str(p.relative_to(root)).replace('\\', '/') for p in (root / directory).glob('*.ts'))
for name in overlay:
    files[name] = root / name
manifest = []
for name, source in sorted(files.items()):
    assert not name.startswith(('src/domain/checkout/', 'src/application/checkout/', 'src/infrastructure/checkout/', 'src/interface/checkout/'))
    assert name != 'src/infrastructure/di/checkout.ts'
    destination = (target / name).resolve()
    assert destination.is_relative_to(target)
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, destination)
    manifest.append({'path': name, 'sha256': hashlib.sha256(source.read_bytes()).hexdigest(), 'opsOverlay': name in overlay})
assert 'middleware.ts' in files
assert (target / 'app/api/checkout/route.ts').read_bytes() == (base / 'app/api/checkout/route.ts').read_bytes()
(target / '.vercel').mkdir()
(target / '.vercel/project.json').write_text(json.dumps({'projectId': 'prj_XhtfDnaj0DtWZBmWnM1BlzqFcKgz', 'orgId': 'team_QfLZmgxpE1WfMPq3qxg7vjxL', 'projectName': 'nexauto'}), encoding='utf-8')
result = {'baseDeployment': 'dpl_4nKjm5R1SLhcpuZVJt6raUG8gTfz', 'isolatedSource': str(target), 'files': manifest, 'b4Included': False}
(out / 'source-manifest.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
print(json.dumps({'source': str(target), 'files': len(manifest), 'b4Included': False}))
