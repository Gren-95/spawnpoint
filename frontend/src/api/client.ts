import { isTooLargeForOneRequest, sendFilesInPieces } from './sendFilesInPieces';

const BASE = '/api';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const PROXY_LIMIT_MESSAGE = 'Your proxy blocks uploads this large. Raise its limit, or copy the files into the data folder.';
const INTERRUPTED_MESSAGE = "The upload was interrupted. If large files keep failing, check your proxy's limit.";

async function send(method: string, path: string, body: unknown): Promise<Response> {
  if (!(body instanceof FormData || body instanceof Blob)) {
    return fetch(`${BASE}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  try {
    const headers: HeadersInit = body instanceof Blob ? { 'Content-Type': 'application/octet-stream' } : {};
    return await fetch(`${BASE}${path}`, { method, headers, body });
  } catch {
    throw new ApiError(0, INTERRUPTED_MESSAGE);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (body instanceof FormData && isTooLargeForOneRequest(body)) {
    return request<T>(method, path, await sendFilesInPieces(body, request));
  }
  const res = await send(method, path, body);
  if (res.status === 401) {
    window.location.href = '/login';
    throw new ApiError(401, 'Authentication required');
  }
  if (!res.headers.get('Content-Type')?.includes('application/json')) { // Not from Spawnpoint itself.
    throw new ApiError(res.status, res.status === 413 ? PROXY_LIMIT_MESSAGE : `Spawnpoint didn't answer (${res.status}). Try again in a moment.`);
  }
  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new ApiError(res.status, json.error?.message ?? 'Request failed');
  }
  return json.data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  delete: <T>(path: string, body?: unknown) => request<T>('DELETE', path, body),
};

/** Route an external mod/pack image URL through the backend cache proxy. */
export function imgProxy(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  return `/api/image-proxy?url=${encodeURIComponent(url)}`;
}

export async function uploadFiles(path: string, files: FileList | File[], extra?: Record<string, string>, relativePaths?: string[]): Promise<void> {
  const fd = new FormData();
  for (const f of Array.from(files)) fd.append('files', f);
  if (extra) for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  if (relativePaths) fd.append('relativePaths', JSON.stringify(relativePaths));
  await api.post(path, fd);
}

export async function uploadPrismExport(file: File, opts: { name?: string; port?: number; memoryMb?: number; javaVersion?: string }): Promise<unknown> {
  const fd = new FormData();
  fd.append('export', file);
  if (opts.name) fd.append('name', opts.name);
  if (opts.port) fd.append('port', String(opts.port));
  if (opts.memoryMb) fd.append('memoryMb', String(opts.memoryMb));
  if (opts.javaVersion) fd.append('javaVersion', opts.javaVersion);
  return api.post('/prism/import', fd);
}
