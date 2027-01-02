import fs from 'fs';
import path from 'path';
import { SERVERS_DIR } from '../config';
import { ApiError } from '../errors';
import type { ExtraPort, ServerConfig } from '../types';
import { describeError } from '../utils/describeError';
import { changeGeyserSettings, readGeyserSettings } from '../utils/geyserSettings';
import { getModsDir } from '../utils/getModsDir';
import { isSamePort } from '../utils/serverPorts';
import { downloadPlugins, FLOODGATE_FILE, getSupport, GEYSER_FILE, type Download } from './crossplayPlugins';
import { parseProperties, readFile, stringifyProperties, writeFile } from './FileService';

export { getSupport };

const FIRST_PORT = 19132; // The one Bedrock fills in by itself.
const PORTS_TO_TRY = 100;
const PROPERTIES = 'server.properties';
const SIGNED_CHAT = 'enforce-secure-profile'; // Bedrock players can't sign their messages.

interface Crossplay {
  isOn: boolean;
  port?: number;
  address?: string; // Known from the first start on.
}

const getDir = ({ id }: ServerConfig) => path.join(SERVERS_DIR, id);
const getConfigFile = ({ type }: ServerConfig) => (
  type === 'fabric' ? 'config/Geyser-Fabric/config.yml' : type === 'neoforge' ? 'config/Geyser-NeoForge/config.yml' : 'plugins/Geyser-Spigot/config.yml'
);
export const getCrossplayPorts = (port: number): ExtraPort[] => [{ port, protocol: 'tcp' }, { port, protocol: 'udp' }];
const hasPorts = ({ extraPorts }: ServerConfig, port: number) => getCrossplayPorts(port).every((needed) => extraPorts.some((open) => isSamePort(open, needed)));

export function readCrossplay(server: ServerConfig): Crossplay {
  const modsDir = getModsDir(getDir(server), server.type);
  const files = fs.existsSync(modsDir) ? fs.readdirSync(modsDir) : [];
  if (![GEYSER_FILE, FLOODGATE_FILE].every((plugin) => files.some((name) => plugin.test(name)))) return { isOn: false };
  try {
    const { port, address, usesFloodgate } = readGeyserSettings(readFile(getDir(server), getConfigFile(server)));
    return port && usesFloodgate && hasPorts(server, port) ? { isOn: true, port, address } : { isOn: false };
  } catch {
    return { isOn: false }; // Missing, or the owner made a mistake in it.
  }
}

export async function chooseBedrockPort(server: ServerConfig, assertFree: (ports: ExtraPort[]) => Promise<void>): Promise<number> {
  const current = readCrossplay(server).port;
  if (current) return current;
  for (let port = FIRST_PORT; port < FIRST_PORT + PORTS_TO_TRY; port++) {
    if (port === server.port || server.extraPorts.some((open) => open.port === port)) continue;
    try {
      await assertFree(getCrossplayPorts(port));
      return port;
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
    }
  }
  throw new ApiError('No free port was found for Bedrock players', 409);
}

function changeSettings(server: ServerConfig, change: { port?: number; address?: string }): string {
  const file = path.join(getDir(server), getConfigFile(server));
  return changeGeyserSettings(fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '', change);
}

function setSignedChat(server: ServerConfig, isRequired: boolean): void {
  const exists = fs.existsSync(path.join(getDir(server), PROPERTIES));
  const properties = exists ? parseProperties(readFile(getDir(server), PROPERTIES)) : {};
  if (properties[SIGNED_CHAT] === String(isRequired)) return;
  writeFile(getDir(server), PROPERTIES, stringifyProperties({ ...properties, [SIGNED_CHAT]: String(isRequired) }));
}

/** A running server keeps the old file open, so each new one is put in its place in one step. */
function writePlugins(modsDir: string, downloads: Download[]): void {
  fs.mkdirSync(modsDir, { recursive: true });
  for (const { name, content, replaces } of downloads) {
    const partial = path.join(modsDir, `${name}.part`);
    fs.writeFileSync(partial, content);
    fs.readdirSync(modsDir).filter((old) => replaces.test(old)).forEach((old) => fs.rmSync(path.join(modsDir, old)));
    fs.renameSync(partial, path.join(modsDir, name));
  }
}

/** Nothing is written until everything has arrived. */
export async function installCrossplay(server: ServerConfig, port: number): Promise<void> {
  const support = await getSupport(server);
  if (support.reason) throw new ApiError(support.reason, 409);
  const modsDir = getModsDir(getDir(server), server.type);
  const settings = changeSettings(server, { port });
  writePlugins(modsDir, await downloadPlugins(server, support, modsDir));
  writeFile(getDir(server), getConfigFile(server), settings);
  setSignedChat(server, false);
}

async function updatePlugins(server: ServerConfig): Promise<void> {
  const support = await getSupport(server);
  if (support.reason) return; // Geyser has moved on. What is installed may still work.
  const modsDir = getModsDir(getDir(server), server.type);
  writePlugins(modsDir, await downloadPlugins(server, support, modsDir));
}

/** Runs before each start. Nothing that fails here keeps the server from starting. Returns what stops Bedrock players from joining. */
export async function prepareCrossplay(server: ServerConfig, findAddress: () => Promise<string>): Promise<string | undefined> {
  if (!readCrossplay(server).isOn) return undefined;
  await updatePlugins(server).catch((err) => describeError(err, 'Crossplay update'));
  try {
    setSignedChat(server, false);
    writeFile(getDir(server), getConfigFile(server), changeSettings(server, { address: await findAddress() }));
    return undefined;
  } catch (err) {
    return describeError(err, 'Crossplay settings').message;
  }
}

/** ViaVersion stays, because the owner may use it for Java players. */
export function removeCrossplay(server: ServerConfig): void {
  const modsDir = getModsDir(getDir(server), server.type);
  const files = fs.existsSync(modsDir) ? fs.readdirSync(modsDir) : [];
  files.filter((name) => GEYSER_FILE.test(name) || FLOODGATE_FILE.test(name)).forEach((name) => fs.rmSync(path.join(modsDir, name)));
  setSignedChat(server, true);
}
