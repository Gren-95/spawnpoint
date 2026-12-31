import { expect, test } from 'bun:test';
import { isForeignRequest } from '../src/utils/isForeignRequest';

const EVIL = 'https://evil.example';

test('should refuse other websites, also where the browser says less', () => {
  expect(isForeignRequest({ origin: EVIL, host: 'mc.example.com', 'sec-fetch-site': 'cross-site' }, [])).toBe(true);
  expect(isForeignRequest({ origin: EVIL, host: '192.168.1.5:3000' }, [])).toBe(true);
  expect(isForeignRequest({ origin: 'null', host: '192.168.1.5:3000' }, [])).toBe(true);
});

test('should accept its own pages, programs and allowed sites', () => {
  expect(isForeignRequest({ origin: 'https://mc.example.com', host: 'backend:3000', 'sec-fetch-site': 'same-origin' }, [])).toBe(false);
  expect(isForeignRequest({ origin: 'http://192.168.1.5:3000', host: '192.168.1.5:3000' }, [])).toBe(false);
  expect(isForeignRequest({ origin: 'http://mc.lan', host: 'backend:3000', 'x-forwarded-host': 'mc.lan' }, [])).toBe(false);
  expect(isForeignRequest({ host: '192.168.1.5:3000' }, [])).toBe(false);
  expect(isForeignRequest({ origin: EVIL, host: 'x', 'sec-fetch-site': 'cross-site' }, [EVIL])).toBe(false);
  expect(isForeignRequest({ origin: EVIL, host: 'x' }, ['*'])).toBe(false);
});
