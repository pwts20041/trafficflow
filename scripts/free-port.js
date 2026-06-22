#!/usr/bin/env node
/**
 * Stop any process listening on the given TCP port(s).
 * Used before `npm run dev` so Next.js always starts on :3000 (never a stale :3000 + new :3001).
 */
const { execSync } = require('child_process');

const ports = process.argv.slice(2).map((p) => Number(p)).filter((p) => p > 0);
if (ports.length === 0) {
  ports.push(3000);
}

let killedAny = false;

function pidsOnPortWindows(port) {
  const pids = new Set();
  try {
    const out = execSync('netstat -ano -p tcp', { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
    for (const line of out.split('\n')) {
      if (!line.includes('LISTENING')) continue;
      const match = line.match(new RegExp(`:${port}\\s`));
      if (!match) continue;
      const parts = line.trim().split(/\s+/);
      const pid = Number(parts[parts.length - 1]);
      if (pid > 0) pids.add(pid);
    }
  } catch {
    // netstat failed — nothing to kill
  }
  return pids;
}

function pidsOnPortUnix(port) {
  try {
    const out = execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
    return new Set(
      out
        .split('\n')
        .map((s) => Number(s.trim()))
        .filter((n) => n > 0)
    );
  } catch {
    return new Set();
  }
}

function killPid(pid) {
  if (process.platform === 'win32') {
    execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' });
  } else {
    execSync(`kill -9 ${pid}`, { stdio: 'ignore' });
  }
}

for (const port of ports) {
  const pids = process.platform === 'win32' ? pidsOnPortWindows(port) : pidsOnPortUnix(port);
  for (const pid of pids) {
    if (pid === process.pid) continue;
    try {
      console.log(`[free-port] Stopping PID ${pid} on port ${port}`);
      killPid(pid);
      killedAny = true;
    } catch {
      console.warn(`[free-port] Could not stop PID ${pid} on port ${port}`);
    }
  }
}

if (killedAny) {
  // Give Windows time to release the port and file locks before Next.js starts.
  try {
    if (process.platform === 'win32') {
      execSync('powershell -Command "Start-Sleep -Milliseconds 800"', { stdio: 'ignore' });
    } else {
      execSync('sleep 0.8', { stdio: 'ignore' });
    }
  } catch {
    // ignore
  }
}
