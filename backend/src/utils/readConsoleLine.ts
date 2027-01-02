export type ConsoleEvent =
  | { type: 'ready' }
  | { type: 'stopping' }
  | { type: 'joined' | 'left'; player: string }
  | { type: 'players'; online: number; max: number }
  | { type: 'crossplayFailed'; reason: string };

const COLORS = /\x1b\[[0-9;]*[\x40-\x7e]/g;
// "[12:00:00] [Server thread/INFO]: " on most servers, "[12:00:00 INFO]: " on Paper.
const LOG_PREFIX = /^(?:\[[^\]]*\]\s*)+:\s?/;
// Typed in the console, or by an operator or RCON, whose name comes first.
const STOPPING = /^(?:Stopping the server|\[[^\]]+: Stopping the server\])$/;
const JOINED_OR_LEFT = /^([\w.*+-]{1,32})(?: \(formerly known as \S+\))? (joined|left) the game$/;
const CROSSPLAY_FAILED = /^(?:\[Geyser-\w+\] )?Built-in signaling will not start! (.+)$/;
const PLAYERS = /^There are (\d+) of a max of (\d+) players/;

// "[2027-01-01 12:00:00:123 INFO] ", which no Java server writes.
const BEDROCK_LINE = /^\[\d{4}-\d\d-\d\d \d\d:\d\d:\d\d:\d{3} INFO\] (.*)$/;
// A player who is still connecting can't be sent a message yet, so joining counts from the moment they spawn.
const BEDROCK_JOINED = /^Player Spawned: (.+) xuid: \d*, pfid:/;
const BEDROCK_LEFT = /^Player disconnected: (.+), xuid: \d*, pfid:/;
const BEDROCK_PLAYERS = /^There are (\d+)\/(\d+) players online:$/;

function readBedrockMessage(message: string): ConsoleEvent | undefined {
  if (message === 'Server started.') return { type: 'ready' };
  if (message === 'Server stop requested.') return { type: 'stopping' };
  const joined = BEDROCK_JOINED.exec(message);
  if (joined) return { type: 'joined', player: joined[1] };
  const left = BEDROCK_LEFT.exec(message);
  if (left) return { type: 'left', player: left[1] };
  const count = BEDROCK_PLAYERS.exec(message);
  return count ? { type: 'players', online: Number(count[1]), max: Number(count[2]) } : undefined;
}

/** Only matches whole messages. Chat has the player's name in front, so nobody can fake one by typing it. */
export function readConsoleLine(line: string): ConsoleEvent | undefined {
  const text = line.replace(COLORS, '').trim();
  const bedrock = BEDROCK_LINE.exec(text);
  if (bedrock) return readBedrockMessage(bedrock[1]);
  const message = text.replace(LOG_PREFIX, '').trim();
  if (/^Done \([\d.]+s\)! For help/.test(message)) return { type: 'ready' };
  if (STOPPING.test(message)) return { type: 'stopping' };
  const failed = CROSSPLAY_FAILED.exec(message);
  if (failed) return { type: 'crossplayFailed', reason: failed[1] };
  const player = JOINED_OR_LEFT.exec(message);
  if (player) return { type: player[2] as 'joined' | 'left', player: player[1] };
  const count = PLAYERS.exec(message);
  return count ? { type: 'players', online: Number(count[1]), max: Number(count[2]) } : undefined;
}
