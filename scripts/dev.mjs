import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const backendPort = Number(process.env.PORT || 8000);
const backendUrl = `http://127.0.0.1:${backendPort}`;

const backend = spawn(
  process.platform === 'win32' ? 'python.exe' : 'python',
  ['main.py'],
  {
    cwd: path.join(root, 'backend'),
    env: { ...process.env, PORT: String(backendPort), UVICORN_RELOAD: '0' },
    stdio: 'inherit',
  },
);

let frontend;
let stopped = false;

function stop() {
  if (stopped) return;
  stopped = true;
  if (frontend) frontend.kill();
  if (backend) backend.kill();
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

backend.on('exit', (code) => {
  if (!stopped) {
    console.error(`[dev] Backend exited before startup completed (exit code ${code ?? 'unknown'}).`);
    stop();
    process.exitCode = code ?? 1;
  }
});

async function waitForBackend(timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ready = await new Promise((resolve) => {
      const request = http.get(`${backendUrl}/`, (response) => {
        response.resume();
        resolve(response.statusCode && response.statusCode < 500);
      });
      request.on('error', () => resolve(false));
      request.setTimeout(1000, () => request.destroy());
    });
    if (ready) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

const ready = await waitForBackend();
if (!ready) {
  console.error(`[dev] Backend did not become ready at ${backendUrl}.`);
  stop();
  process.exit(1);
}

console.log(`[dev] Backend ready at ${backendUrl}; starting Vite.`);
frontend = spawn(
  process.platform === 'win32' ? 'npm.cmd' : 'npm',
  ['run', 'dev', '--prefix', 'frontend'],
  {
    cwd: root,
    env: { ...process.env, BACKEND_URL: backendUrl },
    stdio: 'inherit',
    shell: process.platform === 'win32',
  },
);

frontend.on('exit', (code) => {
  if (!stopped) {
    stop();
    process.exitCode = code ?? 0;
  }
});
