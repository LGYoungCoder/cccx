import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { request } from 'node:http';
import net from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

const DEFAULT_PORT = 5173;
const children = [];

async function cleanupStaleDevProcesses() {
  if (process.platform !== 'win32') {
    return;
  }

  const repoPath = process.cwd().replace(/\\/g, '\\\\');
  const script = `
$repo = '${repoPath}';
$targets = Get-CimInstance Win32_Process | Where-Object {
  ($_.ProcessId -ne $PID) -and
  ($_.Name -ne 'powershell.exe') -and
  (
    ($_.CommandLine -like "*$repo*node_modules*vite\\\\bin\\\\vite.js*") -or
    ($_.CommandLine -like "*$repo*node_modules*typescript\\\\bin\\\\tsc*") -or
    ($_.CommandLine -like "*$repo*node_modules*electron\\\\cli.js*") -or
    ($_.CommandLine -like "*$repo*node_modules\\\\electron\\\\dist\\\\electron.exe*")
  )
} | Select-Object -ExpandProperty ProcessId -Unique;

foreach ($target in $targets) {
  try {
    taskkill /F /T /PID $target | Out-Null
  } catch {
  }
}
`;

  await new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-Command', script], {
      cwd: process.cwd(),
      stdio: 'ignore',
      shell: false
    });

    child.on('exit', () => resolve());
    child.on('error', reject);
  });

  await sleep(800);
}

function spawnChild(command, args, extraEnv = {}) {
  const child = spawn(command, args, {
    cwd: process.cwd(),
    stdio: 'inherit',
    shell: false,
    env: {
      ...process.env,
      ...extraEnv
    }
  });

  children.push(child);
  child.on('exit', (code) => {
    if (code && code !== 0) {
      shutdown(code);
    }
  });

  return child;
}

function shutdown(code = 0) {
  for (const child of children) {
    if (!child.killed) {
      child.kill();
    }
  }
  process.exit(code);
}

async function canUsePort(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => resolve(false));
    server.listen({ host: '127.0.0.1', port }, () => {
      server.close(() => resolve(true));
    });
  });
}

async function pickRendererPort(startPort = DEFAULT_PORT) {
  for (let port = startPort; port < startPort + 50; port += 1) {
    if (await canUsePort(port)) {
      return port;
    }
  }

  throw new Error(`找不到可用的开发端口，起始端口 ${startPort}`);
}

function isServerReady(port) {
  return new Promise((resolve) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path: '/',
        timeout: 1000
      },
      (res) => {
        resolve(res.statusCode === 200);
        res.resume();
      }
    );

    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.end();
  });
}

async function waitForReady(port) {
  for (let i = 0; i < 60; i += 1) {
    if (existsSync('dist-electron/electron/main.js') && (await isServerReady(port))) {
      return;
    }
    await sleep(500);
  }

  throw new Error('开发环境启动超时');
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

await cleanupStaleDevProcesses();

const rendererPort = await pickRendererPort();
const rendererUrl = `http://127.0.0.1:${rendererPort}`;

console.log(`[dev] 使用渲染端口 ${rendererPort}`);

spawnChild(
  process.platform === 'win32' ? 'cmd' : 'npm',
  process.platform === 'win32'
    ? ['/c', 'npm', 'run', 'build:electron', '--', '--watch']
    : ['run', 'build:electron', '--', '--watch']
);
spawnChild(
  process.platform === 'win32' ? 'cmd' : 'npm',
  process.platform === 'win32'
    ? ['/c', 'npm', 'run', 'dev:renderer-internal']
    : ['run', 'dev:renderer-internal'],
  {
    CCCX_DEV_PORT: String(rendererPort)
  }
);

await waitForReady(rendererPort);

spawnChild(
  process.platform === 'win32' ? 'cmd' : 'npx',
  process.platform === 'win32' ? ['/c', 'npx', 'electron', '.'] : ['electron', '.'],
  {
    VITE_DEV_SERVER_URL: rendererUrl
  }
);
