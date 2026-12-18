import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Include both trees, even when no test imports a module yet. Untested legacy
// code must lower coverage rather than disappear from the report.
async function load(directory) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) await load(target);
    else if (entry.name.endsWith('.ts')) await import(pathToFileURL(target).href);
  }
}
await load(path.resolve('src/domain'));
await load(path.resolve('src/application'));
await load(path.resolve('lib/domain'));
await load(path.resolve('lib/application'));
