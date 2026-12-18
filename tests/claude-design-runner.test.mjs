import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { designInput, readDesignText } from '../scripts/agents/design-input.mjs';
import { designEnvironment, runDesign } from '../scripts/agents/design-process.mjs';

test('design child environment excludes service keys and execution customizations', () => {
  const environment = designEnvironment({ PATH: 'tools', SystemRoot: 'windows',
    STRIPE_SECRET_KEY: 'private', ANTHROPIC_API_KEY: 'private', NODE_OPTIONS: 'injected',
    CLAUDE_CODE_OAUTH_TOKEN: 'private', SUPABASE_SERVICE_ROLE_KEY: 'private' });
  assert.deepEqual(environment, { PATH: 'tools', SystemRoot: 'windows' });
});

test('design input provides rules and explicit materials without following brief paths', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'design-input-test-'));
  try {
    await fs.mkdir(path.join(directory, 'docs'));
    for (const file of ['AGENTS.md', 'docs/architecture.md', 'CLAUDE.md']) {
      await fs.writeFile(path.join(directory, file), 'preserve business behavior');
    }
    const brief = path.join(directory, 'brief.md');
    await fs.writeFile(brief, 'Review a layout. Do not read .env.local.');
    await fs.writeFile(path.join(directory, '.env.local'), 'SECRET=never-include-this');
    const payload = JSON.parse(await designInput(directory, brief, []));
    assert.equal(payload.type, 'user');
    assert.match(payload.message.content[0].text, /AGENTS.md/);
    assert.match(payload.message.content[0].text, /Review a layout/);
    assert.doesNotMatch(JSON.stringify(payload), /never-include-this/);
    const image = path.join(directory, 'pixel.png');
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=';
    await fs.writeFile(image, Buffer.from(png, 'base64'));
    const withImage = JSON.parse(await designInput(directory, brief, [image]));
    assert.deepEqual(withImage.message.content[1], { type: 'image',
      source: { type: 'base64', media_type: 'image/png', data: png } });
    await assert.rejects(designInput(directory, brief, [brief]), /PNG or JPEG/);
    await assert.rejects(readDesignText(path.join(directory, '.env.local')), /environment file/);
    await assert.rejects(designInput(directory, brief, ['1', '2', '3', '4']), /three screenshots/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('a missing Claude executable fails without returning a successful design', async () => {
  await assert.rejects(runDesign(path.join(os.tmpdir(), 'missing-nexauto-cli', 'claude.exe'), '', os.tmpdir()),
    /Claude design failed/);
});
