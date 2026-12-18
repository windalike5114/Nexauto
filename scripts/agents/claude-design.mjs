import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { designInput } from './design-input.mjs';
import { claudeExecutable, runDesign } from './design-process.mjs';

const project = fileURLToPath(new URL('../../', import.meta.url));

async function main() {
  const [brief, ...images] = process.argv.slice(2);
  if (!brief) throw new Error('Usage: node scripts/agents/claude-design.mjs <brief.md> [screenshot.png ...]');
  const executable = claudeExecutable();
  const input = await designInput(project, brief, images);
  // Run outside the repository: only the explicit brief, rules, and images are supplied.
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'nexauto-design-'));
  try {
    const result = await runDesign(executable, input, cwd);
    const folder = path.join(project, 'outputs', 'claude-design');
    await fs.mkdir(folder, { recursive: true });
    const output = path.join(folder, `${new Date().toISOString().replaceAll(':', '-')}.md`);
    await fs.writeFile(output, result + '\n', { encoding: 'utf8', flag: 'wx' });
    console.log(output);
  } finally {
    await fs.rmdir(cwd);
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
