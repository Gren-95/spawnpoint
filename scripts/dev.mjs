#!/usr/bin/env node
/**
 * dev.mjs: install dependencies, then start the backend and frontend dev servers together
 *
 * Usage:
 *   npm run dev
 *
 * Backend:  http://localhost:3000  (bun --hot)
 * Frontend: http://localhost:5173  (vite, proxies /api → :3000)
 *
 * Press Ctrl+C to stop both.
 */

import { spawn, spawnSync } from 'child_process';
import { connect } from 'net';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const RESET  = '\x1b[0m';
const GREEN  = '\x1b[32m';
const BLUE   = '\x1b[34m';
const YELLOW = '\x1b[33m';
const RED    = '\x1b[31m';

function prefix(label, color) {
  return (data) => {
    const lines = data.toString().replace(/\n$/, '').split('\n');
    for (const line of lines) {
      process.stdout.write(`${color}[${label}]${RESET} ${line}\n`);
    }
  };
}

function install(cmd, args, cwd) {
  const { status } = spawnSync(cmd, args, { cwd, stdio: 'inherit' });
  if (status !== 0) {
    console.error(`${RED}Couldn't run "${cmd} ${args.join(' ')}" in ${cwd}${RESET}`);
    process.exit(1);
  }
}

function isPortTaken(port) {
  return new Promise((resolve) => {
    const socket = connect(port, 'localhost');
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => resolve(false));
  });
}

function startProcess(label, color, cmd, args, cwd) {
  const proc = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stdout.on('data', prefix(label, color));
  proc.stderr.on('data', prefix(label, color));
  proc.on('exit', (code) => {
    if (code !== null && code !== 0) {
      process.stdout.write(`${RED}[${label}] exited with code ${code}${RESET}\n`);
      shutdown(1);
    }
  });
  return proc;
}

const backendPort = Number(process.env.PORT ?? 3000);
if (await isPortTaken(backendPort)) {
  console.error(`${RED}Port ${backendPort} is taken. If Spawnpoint runs in Docker, stop it first: docker compose down${RESET}`);
  process.exit(1);
}

install('bun', ['install'], join(ROOT, 'backend'));
install('npm', ['install', '--no-audit', '--no-fund'], join(ROOT, 'frontend'));

console.log(`${GREEN}Starting Spawnpoint dev servers...${RESET}`);
console.log(`${BLUE}[backend]${RESET} http://localhost:3000`);
console.log(`${YELLOW}[frontend]${RESET} http://localhost:5173\n`);

const backend  = startProcess('backend',  BLUE,   'bun', ['--hot', 'run', 'src/index.ts'], join(ROOT, 'backend'));
const frontend = startProcess('frontend', YELLOW, 'npm', ['run', 'dev'],                   join(ROOT, 'frontend'));

function shutdown(exitCode) {
  console.log(`\n${GREEN}Shutting down...${RESET}`);
  backend.kill();
  frontend.kill();
  process.exit(exitCode);
}

process.on('SIGINT',  () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
