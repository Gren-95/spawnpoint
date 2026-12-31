#!/usr/bin/env node
/**
 * horizon-prepare.mjs: prepare the game files Horizon servers need, once, from your own copy of Minecraft
 *
 * Install Minecraft 26.4.1 in Prism Launcher and start it once, then run:
 *   node scripts/horizon-prepare.mjs [prism_folder]
 *
 * The files go to horizon/ in Spawnpoint's data folder.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const MC_VERSION = '26.4.1';
const IMAGE = 'spawnpoint-horizon-prepare';
const ROOT = path.resolve(import.meta.dirname, '..');
const PRISM_FOLDERS = [
  '.var/app/org.prismlauncher.PrismLauncher/data/PrismLauncher',
  '.local/share/PrismLauncher',
  'Library/Application Support/PrismLauncher',
].map((folder) => path.join(homedir(), folder));

function fail(message) {
  console.error(message);
  process.exit(1);
}

function docker(...args) {
  const { status } = spawnSync('docker', args, { stdio: 'inherit' });
  if (status !== 0) fail('Preparing the game files failed. The reason is above.');
}

function dataDir() {
  const envFile = path.join(ROOT, '.env');
  const env = existsSync(envFile) ? readFileSync(envFile, 'utf8') : '';
  const configured = env.match(/^HOST_DATA_DIR=(.+)$/m)?.[1].trim();
  return path.resolve(ROOT, configured ?? 'data');
}

const prism = process.argv[2] ? path.resolve(process.argv[2]) : PRISM_FOLDERS.find(existsSync);
if (!prism || !existsSync(prism)) fail('No Prism Launcher folder found. Pass its path as the first argument.');
if (!existsSync(path.join(prism, 'libraries/com/mojang/minecraft', MC_VERSION))) {
  fail(`Minecraft ${MC_VERSION} is not in ${prism}. Create an instance with that version, start it once, then run this again.`);
}

const output = path.join(dataDir(), 'horizon');
docker('build', '--target', 'prepare', '-t', IMAGE, path.join(ROOT, 'backend/src/horizon'));
docker('run', '--rm', '-v', `${prism}:/prism:ro`, '-v', `${output}:/output`, IMAGE,
  '--prepare', '--prism-dir', '/prism', '--output', `/output/${MC_VERSION}`);
console.log(`Game files are ready in ${path.join(output, MC_VERSION)}. You can start Horizon servers now.`);
