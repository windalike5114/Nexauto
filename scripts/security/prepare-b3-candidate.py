"""Freeze reviewed application sources; never upload local backups or secrets."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess

root = Path.cwd().resolve()
target = root / 'outputs/b3-security-20261028/candidate/source'
target.mkdir(parents=True, exist_ok=False)
listed = subprocess.check_output(['git', 'ls-files', '--cached', '--others', '--exclude-standard', '-z']).decode('utf-8').split('\0')
allowed = {'app', 'components', 'lib', 'src', 'utils', 'public', 'data', 'types'}
config = {'package.json', 'package-lock.json', 'next.config.ts', 'next.config.mjs', 'next.config.js', 'next-env.d.ts', 'tsconfig.json', 'postcss.config.mjs', 'postcss.config.js', 'tailwind.config.ts', 'tailwind.config.js', 'vercel.json', '.vercelignore', 'middleware.ts', 'eslint.config.mjs'}
manifest = []
for name in sorted(set(listed)):
    if not name:
        continue
    relative = Path(name)
    if relative.parts[0] not in allowed and name not in config:
        continue
    source = root / relative
    if not source.is_file():
        continue
    if source.is_symlink() or not source.resolve().is_relative_to(root):
        raise ValueError('Unsafe release source')
    if any(part.startswith('.env') for part in relative.parts):
        raise ValueError('Environment file in release')
    destination = target / relative
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, destination)
    manifest.append({'path': name, 'size': source.stat().st_size, 'sha256': hashlib.sha256(source.read_bytes()).hexdigest()})
(target.parent / 'manifest.json').write_text(json.dumps({'files': manifest, 'count': len(manifest), 'bytes': sum(row['size'] for row in manifest)}, indent=2), encoding='utf-8')
print(json.dumps({'source': str(target), 'files': len(manifest), 'bytes': sum(row['size'] for row in manifest)}))
