import path from 'path';
import { parseOidcSettings } from './utils/parseOidcSettings';

// import.meta.dir is /app/src in Docker, one level up is /app
const APP_ROOT = path.resolve(import.meta.dir, '..');

export const PORT = parseInt(process.env.PORT ?? '3000', 10);
export const DATA_DIR = process.env.DATA_DIR ?? path.join(APP_ROOT, 'data');
export const DB_PATH = path.join(DATA_DIR, 'mc.db');
export const JARS_DIR = path.join(DATA_DIR, 'jars');
export const SERVERS_DIR = path.join(DATA_DIR, 'servers');
export const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
export const PUBLIC_DIR = path.join(APP_ROOT, 'public');

export const MC_IMAGE = 'itzg/minecraft-server';
export const RCON_PORT_INSIDE_CONTAINER = 25575;
export const CONSOLE_BUFFER_SIZE = 1000;
export const DEFAULT_JVM_FLAGS = '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200';

export const DASHBOARD_USER = process.env.DASHBOARD_USER ?? '';
export const DASHBOARD_PASSWORD = process.env.DASHBOARD_PASSWORD ?? '';

export const OIDC_SETTINGS = parseOidcSettings(process.env);

/** How people sign in. Undefined leaves the dashboard open. OIDC replaces the password login. */
export const LOGIN_METHOD = OIDC_SETTINGS ? 'oidc' : DASHBOARD_USER && DASHBOARD_PASSWORD ? 'password' : undefined;

// CORS_ORIGIN: comma-separated list of allowed origins, or * for all.
// If unset, CORS is disabled (same-origin only, recommended for production).
export const CORS_ORIGIN = process.env.CORS_ORIGIN ?? '';
export const CORS_ORIGINS = CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean);

export const APP_VERSION = process.env.BUILD_VERSION ?? '';

