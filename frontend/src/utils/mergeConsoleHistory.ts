export interface ConsoleLine {
  text: string;
  ts: number;
  sent?: boolean; // Typed here, so the server's history does not have it.
}

export const MAX_CONSOLE_LINES = 1000;

/** Adds only the lines missed since the last one received. Without anything in common, the history replaces the lines. */
export function mergeConsoleHistory(lines: ConsoleLine[], history: string[], now: number): ConsoleLine[] {
  if (history.length === 0) return lines; // Spawnpoint forgets the output of stopped servers when it restarts.
  const received = lines.filter(({ sent }) => !sent).map(({ text }) => text);
  const toLines = (texts: string[]) => texts.map((text) => ({ text, ts: now }));

  for (let end = history.length; end > 0 && received.length > 0; end--) {
    const overlap = Math.min(end, received.length);
    const isMatch = received.slice(-overlap).every((text, i) => text === history[end - overlap + i]);
    if (isMatch) return [...lines, ...toLines(history.slice(end))].slice(-MAX_CONSOLE_LINES);
  }
  return toLines(history).slice(-MAX_CONSOLE_LINES);
}
