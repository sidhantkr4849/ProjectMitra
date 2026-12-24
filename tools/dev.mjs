import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiPort = Number(process.env.PORT) || 4000;
const webPort = 5173;

function portIsOpen(port) {
  return new Promise((resolvePort) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    let settled = false;
    const finish = (open) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolvePort(open);
    };

    socket.setTimeout(500);
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.once('timeout', () => finish(false));
  });
}

async function inspectService(name, url, port, matchesResponse) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
    const body = await response.text();
    return {
      name,
      port,
      healthy: response.ok && matchesResponse(body),
      occupied: true
    };
  } catch {
    return { name, port, healthy: false, occupied: await portIsOpen(port) };
  }
}

const [api, web] = await Promise.all([
  inspectService(
    'API',
    `http://127.0.0.1:${apiPort}/api/v1/health`,
    apiPort,
    (body) => {
      try {
        const payload = JSON.parse(body);
        return payload?.data?.status === 'ok' && payload?.data?.database === 'connected';
      } catch {
        return false;
      }
    }
  ),
  inspectService(
    'Web',
    `http://127.0.0.1:${webPort}/`,
    webPort,
    (body) => body.includes('ProjectMitra')
  )
]);

const services = [api, web];
const occupiedByOtherApp = services.filter((service) => service.occupied && !service.healthy);
if (occupiedByOtherApp.length) {
  for (const service of occupiedByOtherApp) {
    console.error(
      `[dev] Port ${service.port} is occupied, but the ProjectMitra ${service.name} did not answer its health check. ` +
      'The dev command stopped before starting or stopping any process.'
    );
  }
  process.exit(1);
}

if (api.healthy && web.healthy) {
  console.log('[dev] ProjectMitra is already running.');
  console.log(`[dev] Web: http://localhost:${webPort}/`);
  console.log(`[dev] API: http://localhost:${apiPort}/api/v1/health`);
  process.exit(0);
}

const toStart = services.filter((service) => !service.healthy);
const alreadyRunning = services.filter((service) => service.healthy);
for (const service of alreadyRunning) {
  console.log(`[dev] ${service.name} is already running on port ${service.port}.`);
}

const viteCli = resolve(root, 'node_modules', 'vite', 'bin', 'vite.js');
const definitions = {
  API: {
    cwd: resolve(root, 'backend'),
    args: ['--experimental-strip-types', 'src/server.ts']
  },
  Web: {
    cwd: resolve(root, 'frontend'),
    args: [viteCli, '--host', '0.0.0.0']
  }
};

console.log(`[dev] Starting the missing service${toStart.length === 1 ? '' : 's'}...`);
const children = [];
let shuttingDown = false;

function stopChildren() {
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}

function shutdown(signal, exitCode) {
  if (shuttingDown) return;
  shuttingDown = true;
  process.exitCode = exitCode;
  stopChildren();
  if (signal) console.log(`[dev] Stopped (${signal}).`);
}

process.on('SIGINT', () => shutdown('SIGINT', 130));
process.on('SIGTERM', () => shutdown('SIGTERM', 143));

for (const service of toStart) {
  const definition = definitions[service.name];
  const child = spawn(process.execPath, definition.args, {
    cwd: definition.cwd,
    stdio: 'inherit',
    windowsHide: true
  });
  children.push(child);

  child.once('error', (error) => {
    console.error(`[dev] Could not start ${service.name}: ${error.message}`);
    shutdown(undefined, 1);
  });

  child.once('exit', (code, signal) => {
    if (!shuttingDown) shutdown(undefined, signal ? 1 : (code ?? 1));
  });
}
