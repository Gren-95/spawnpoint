import type { IncomingHttpHeaders } from 'http';

const hostnameOf = (address: string): string | undefined => (URL.canParse(address) ? new URL(address).hostname : undefined);

/** Whether another website sent this through the visitor's browser. Programs send no Origin, so they are never foreign. */
export function isForeignRequest(headers: IncomingHttpHeaders, allowedOrigins: string[]): boolean {
  const { origin, host } = headers;
  if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return false;
  const site = headers['sec-fetch-site'];
  if (site) return site === 'cross-site';
  // Browsers leave that header out on http addresses other than localhost.
  const hosts = [host, headers['x-forwarded-host']].flat().filter((name) => name !== undefined);
  return !hosts.some((name) => hostnameOf(`http://${name}`) === hostnameOf(origin));
}
