import { spawn } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const serverEntry = path.join(root, 'server', 'index.js');
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

const apiProc = spawn(process.execPath, [serverEntry], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env },
});

const viteProc = spawn(process.execPath, [viteBin], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env },
});

let closing = false;
function shutdown(code = 0) {
  if (closing) return;
  closing = true;
  try { apiProc.kill('SIGTERM'); } catch {}
  try { viteProc.kill('SIGTERM'); } catch {}
  process.exit(code);
}

apiProc.on('exit', (code) => {
  if (!closing && code && code !== 0) shutdown(code);
});

viteProc.on('exit', (code) => {
  if (!closing) shutdown(code || 0);
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

