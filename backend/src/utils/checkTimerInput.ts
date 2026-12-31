import { ApiError } from '../errors';

const isWithin = (value: unknown, min: number, max: number) => Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
const MAX_INTERVAL_MINUTES = 7 * 24 * 60; // A timer set to more than 24 days would go off nonstop.

/** Both check only the fields that were sent. */
export function checkScheduleInput({ action, hour, minute, days, enabled }: Record<string, unknown>): void {
  if (action !== undefined && !['start', 'stop', 'restart'].includes(action as string)) throw new ApiError('action must be "start", "stop", or "restart"', 400);
  if (hour !== undefined && !isWithin(hour, 0, 23)) throw new ApiError('hour must be 0 to 23', 400);
  if (minute !== undefined && !isWithin(minute, 0, 59)) throw new ApiError('minute must be 0 to 59', 400);
  if (days !== undefined && !(Array.isArray(days) && days.every((day) => isWithin(day, 0, 6)))) throw new ApiError('days must be a list of numbers from 0 to 6', 400);
  if (enabled !== undefined && typeof enabled !== 'boolean') throw new ApiError('enabled must be true or false', 400);
}

export function checkMessageInput({ type, content, intervalMinutes, enabled }: Record<string, unknown>): void {
  if (type !== undefined && !['join', 'timed'].includes(type as string)) throw new ApiError('type must be "join" or "timed"', 400);
  if (content !== undefined && (typeof content !== 'string' || !content.trim())) throw new ApiError('The message is empty', 400);
  if (intervalMinutes != null && !isWithin(intervalMinutes, 1, MAX_INTERVAL_MINUTES)) throw new ApiError('Repeat a message every minute to every 7 days', 400);
  if (enabled !== undefined && typeof enabled !== 'boolean') throw new ApiError('enabled must be true or false', 400);
}
