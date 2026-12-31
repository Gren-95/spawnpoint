/** "neoforge-21.1.0-beta" becomes ["neoforge", "21.1.0-beta"]. */
export function splitLoaderId(id: string): [loader: string, version: string] {
  const dash = id.indexOf('-');
  return dash < 0 ? [id, ''] : [id.slice(0, dash), id.slice(dash + 1)];
}
