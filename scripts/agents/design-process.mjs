import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

export function claudeExecutable(environment = process.env) {
  if (process.platform !== 'win32') return 'claude';
  const local = environment.LOCALAPPDATA ?? '';
  const candidates = [
    path.join(environment.USERPROFILE ?? '', '.local', 'bin', 'claude.exe'),
    path.join(local, 'Microsoft', 'WinGet', 'Packages',
      'Anthropic.ClaudeCode_Microsoft.Winget.Source_8wekyb3d8bbwe', 'claude.exe'),
    ...(environment.PATH ?? '').split(path.delimiter).map(folder => path.join(folder, 'claude.exe')),
  ];
  const executable = candidates.find(file => existsSync(file));
  if (!executable) throw new Error('Claude Code CLI is not installed.');
  return executable;
}

export function designEnvironment(environment = process.env) {
  const allowed = /^(?:PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|USERPROFILE|HOME|APPDATA|LOCALAPPDATA|TEMP|TMP|PROGRAMFILES(?:\(X86\))?|PROGRAMDATA|USERNAME|USERDOMAIN|LANG|LC_ALL)$/i;
  return Object.fromEntries(Object.entries(environment).filter(([key]) => allowed.test(key)));
}

export const designArguments = ['-p', '--safe-mode', '--restricted', '--tools', '',
  '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--no-chrome',
  '--permission-mode', 'dontAsk', '--no-session-persistence',
  '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--max-turns', '3'];

export function runDesign(executable, input, cwd) {
  return new Promise((resolve, reject) => {
    const child = execFile(executable, designArguments, {
      cwd, env: designEnvironment(), windowsHide: true, timeout: 300000,
      maxBuffer: 10 * 1024 * 1024, encoding: 'utf8',
    }, (error, stdout) => {
      if (error) { reject(new Error('Claude design failed; check local Claude login and account availability.')); return; }
      try {
        const replies = stdout.trim().split('\n').map(line => JSON.parse(line));
        const reply = replies.findLast(value => value.type === 'result');
        if (!reply || reply.is_error || typeof reply.result !== 'string' || !reply.result.trim()) {
          throw new Error('Claude did not return a successful design result.');
        }
        resolve(reply.result);
      } catch { reject(new Error('Claude did not return a valid successful design result.')); }
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}
