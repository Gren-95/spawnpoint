import { ApiError } from '../errors';
import fs from 'fs';
import path from 'path';

export function safePath(serverDir: string, requestedPath: string): string {
  const resolved = path.resolve(serverDir, requestedPath.replace(/^\/+/, ''));
  const base = path.resolve(serverDir);
  if (resolved !== base && !resolved.startsWith(base + path.sep)) {
    throw new ApiError('Path traversal detected', 403);
  }
  const [realBase, realTarget] = [followLinks(base), followLinks(resolved)];
  if (realTarget !== realBase && !realTarget.startsWith(realBase + path.sep)) {
    throw new ApiError('This link leads outside the server folder', 403);
  }
  return resolved;
}

/** Where a path really ends up. Parts that don't exist yet are kept as they are. */
function followLinks(target: string): string {
  if (fs.lstatSync(target, { throwIfNoEntry: false })) {
    try {
      return fs.realpathSync(target);
    } catch {
      throw new ApiError("This link doesn't lead anywhere", 404);
    }
  }
  const parent = path.dirname(target);
  return parent === target ? target : path.join(followLinks(parent), path.basename(target));
}

/** For deleting and moving, which work on a link itself and not on what it leads to. */
function safeEntry(serverDir: string, requestedPath: string): string {
  const target = path.resolve(serverDir, requestedPath.replace(/^\/+/, ''));
  if (target === path.resolve(serverDir)) throw new ApiError("The server folder itself can't be changed", 400);
  return path.join(safePath(serverDir, path.relative(path.resolve(serverDir), path.dirname(target))), path.basename(target));
}

export interface FileEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  mtime: string;
}

export function listDir(serverDir: string, relativePath: string): FileEntry[] {
  const target = safePath(serverDir, relativePath);
  if (!fs.existsSync(target)) return [];

  return fs.readdirSync(target).map((name) => {
    const full = path.join(target, name);
    const stat = fs.statSync(full, { throwIfNoEntry: false }) ?? fs.lstatSync(full); // A link can lead nowhere.
    return {
      name,
      path: path.join(relativePath, name).replace(/\\/g, '/'),
      isDir: stat.isDirectory(),
      size: stat.size,
      mtime: stat.mtime.toISOString(),
    };
  }).sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function readFile(serverDir: string, relativePath: string): string {
  const target = safePath(serverDir, relativePath);
  return fs.readFileSync(target, 'utf8');
}

export function writeFile(serverDir: string, relativePath: string, content: string): void {
  const target = safePath(serverDir, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf8');
}

export function deleteEntry(serverDir: string, relativePath: string): void {
  fs.rmSync(safeEntry(serverDir, relativePath), { recursive: true });
}

export function renameEntry(serverDir: string, fromPath: string, toPath: string): void {
  const src = safeEntry(serverDir, fromPath);
  const dst = safeEntry(serverDir, toPath);
  if (!fs.existsSync(src)) throw new ApiError('Source not found', 404);
  if (fs.existsSync(dst)) throw new ApiError('Destination already exists', 409);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.renameSync(src, dst);
}

export function makeDir(serverDir: string, relativePath: string): void {
  const target = safePath(serverDir, relativePath);
  fs.mkdirSync(target, { recursive: true });
}

/** Minecraft writes "minecraft\\:normal", but reads it without the backslash too. Line breaks and \\u codes stay as they are. */
const unescapeValue = (value: string) => value.replace(/\\(.)/g, (escaped, char: string) => (':=#!'.includes(char) ? char : escaped));

export function parseProperties(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    result[trimmed.slice(0, idx)] = unescapeValue(trimmed.slice(idx + 1));
  }
  return result;
}

export function stringifyProperties(props: Record<string, string>): string {
  const lines = ['# Minecraft server properties', `# Generated ${new Date().toUTCString()}`, ''];
  for (const [k, v] of Object.entries(props)) {
    lines.push(`${k}=${v}`);
  }
  return lines.join('\n') + '\n';
}
