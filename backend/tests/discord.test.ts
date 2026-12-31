import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { isDiscordWebhook, sendDiscordMessage } from '../src/services/discord';
import { createCrashCounter } from '../src/utils/createCrashCounter';

const WEBHOOK = 'https://discord.com/api/webhooks/123/secret-token';
const fetchSpy = spyOn(globalThis, 'fetch');
afterEach(() => { fetchSpy.mockReset(); });
const answer = (status: number) => fetchSpy.mockImplementation((async () => new Response(null, { status })) as unknown as typeof fetch);
const send = (title = 'Hello') => sendDiscordMessage(WEBHOOK, { title, color: 1 });

test('should only accept Discord webhook addresses', () => {
  expect([WEBHOOK, 'https://ptb.discord.com/api/v10/webhooks/1/a-B_c'].every(isDiscordWebhook)).toBe(true);
  expect([
    'http://discord.com/api/webhooks/1/a', 'https://discord.com.evil.net/api/webhooks/1/a', 'https://evil.net/https://discord.com/api/webhooks/1/a',
    'https://discord.com@evil.net/api/webhooks/1/a', `${WEBHOOK}/../../x`, `${WEBHOOK}\n`, '', undefined,
  ].some(isDiscordWebhook)).toBe(false);
});

describe('sending a message', () => {
  test('should never ping anyone, whatever the server is called', async () => {
    answer(204);
    await send('@everyone crashed'.padEnd(400, '!'));
    const body = JSON.parse(fetchSpy.mock.calls[0][1]!.body as string);
    expect(body.allowed_mentions).toEqual({ parse: [] });
    expect(body.embeds[0].title).toHaveLength(256);
  });
  test('should explain what went wrong without giving away the address', async () => {
    answer(404);
    await expect(send()).rejects.toThrow('Discord does not know this webhook');
    answer(429);
    await expect(send()).rejects.toThrow('Discord refused the message (429)');
    fetchSpy.mockImplementation((async () => { throw new Error(`Failed to open ${WEBHOOK}`); }) as unknown as typeof fetch);
    const error = await send().catch((err: Error) => err.message);
    expect(error).toBe('Could not reach Discord');
  });
});

describe('counting crashes in a row', () => {
  const MINUTE = 60_000;
  test('should count up, per server', () => {
    const crashes = createCrashCounter();
    expect([crashes.record('a', 0), crashes.record('a', MINUTE), crashes.record('b', 0), crashes.record('a', 9 * MINUTE)]).toEqual([1, 2, 1, 3]);
  });
  test('should start again after a stable run or a reset', () => {
    const crashes = createCrashCounter();
    crashes.record('a', 0);
    expect(crashes.record('a', 10 * MINUTE)).toBe(1);
    crashes.reset('a');
    expect(crashes.record('a', 0)).toBe(1);
  });
});
