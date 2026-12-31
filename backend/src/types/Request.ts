import type { Request as ExpressRequest } from 'express';

/** No address here has a part that repeats, so every parameter is a single text. */
export type Request = ExpressRequest<Record<string, string>>;
