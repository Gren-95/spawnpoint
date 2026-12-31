export interface DiscordMessage {
  title: string;
  description?: string;
  color: number;
}

export const DISCORD_COLORS = { good: 0x5da832, bad: 0xdc2626 } as const;

const WEBHOOK_PATTERN = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api(?:\/v\d+)?\/webhooks\/\d+\/[\w-]+$/;
const TIMEOUT_MS = 10_000;
const MAX_TITLE = 256;
const MAX_DESCRIPTION = 1000;

/** Only real Discord addresses, so this cannot be used to reach other machines on the network. */
export const isDiscordWebhook = (value: unknown): value is string => typeof value === 'string' && WEBHOOK_PATTERN.test(value);

/** Throws without the address in the message, because anyone who has it can post to the channel. */
export async function sendDiscordMessage(webhook: string, { title, description, color }: DiscordMessage): Promise<void> {
  let status: number;
  try {
    const res = await fetch(webhook, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Spawnpoint',
        allowed_mentions: { parse: [] }, // A server named "@everyone" must not ping anyone.
        embeds: [{ title: title.slice(0, MAX_TITLE), description: description?.slice(0, MAX_DESCRIPTION), color }],
      }),
    });
    status = res.status;
  } catch {
    throw new Error('Could not reach Discord');
  }
  if (status === 404 || status === 401) throw new Error('Discord does not know this webhook');
  if (status >= 400) throw new Error(`Discord refused the message (${status})`);
}
