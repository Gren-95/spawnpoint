export type ConsoleEvent =
  | { type: 'ready' }
  | { type: 'stopping' }
  | { type: 'joined' | 'left'; player: string }
  | { type: 'players'; online: number; max: number };

const COLORS = /\x1b\[[0-9;]*[\x40-\x7e]/g;
// "[12:00:00] [Server thread/INFO]: " on most servers, "[12:00:00 INFO]: " on Paper.
const LOG_PREFIX = /^(?:\[[^\]]*\]\s*)+:\s?/;
// Typed in the console, or by an operator or RCON, whose name comes first.
const STOPPING = /^(?:Stopping the server|\[[^\]]+: Stopping the server\])$/;
const JOINED_OR_LEFT = /^([\w.*+-]{1,32})(?: \(formerly known as \S+\))? (joined|left) the game$/;
const PLAYERS = /^There are (\d+) of a max of (\d+) players/;

/** Only matches whole messages. Chat has the player's name in front, so nobody can fake one by typing it. */
export function readConsoleLine(line: string): ConsoleEvent | undefined {
  const message = line.replace(COLORS, '').replace(LOG_PREFIX, '').trim();
  if (/^Done \([\d.]+s\)! For help/.test(message)) return { type: 'ready' };
  if (STOPPING.test(message)) return { type: 'stopping' };
  const player = JOINED_OR_LEFT.exec(message);
  if (player) return { type: player[2] as 'joined' | 'left', player: player[1] };
  const count = PLAYERS.exec(message);
  return count ? { type: 'players', online: Number(count[1]), max: Number(count[2]) } : undefined;
}
