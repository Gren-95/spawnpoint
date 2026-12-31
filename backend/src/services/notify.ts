import { getDiscordEvents, getDiscordWebhook, type DiscordEvents } from '../models/DiscordSettings';
import { sendDiscordMessage, type DiscordMessage } from './discord';

/** Never throws, so a Discord problem cannot get in the way of the work it reports on. */
export async function notify(event: keyof DiscordEvents, message: DiscordMessage): Promise<void> {
  try {
    const webhook = getDiscordWebhook();
    if (!webhook || !getDiscordEvents()[event]) return;
    await sendDiscordMessage(webhook, message);
  } catch (err) {
    console.error(`[discord] ${(err as Error).message}`);
  }
}
