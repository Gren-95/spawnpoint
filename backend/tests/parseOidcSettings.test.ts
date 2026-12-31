import { describe, expect, test } from 'bun:test';
import { parseOidcSettings } from '../src/utils/parseOidcSettings';

const COMPLETE = {
  PUBLIC_URL: 'https://mc.example.com/', OIDC_ISSUER: 'https://auth.example.com', OIDC_CLIENT_ID: 'spawnpoint',
  OIDC_CLIENT_SECRET: 'secret', OIDC_ALLOWED_EMAILS: ' Ann@Example.com, bo@example.com ',
};

describe('reading OIDC settings', () => {
  test('should stay off when nothing is set or everything is empty', () => {
    expect(parseOidcSettings({ PUBLIC_URL: 'https://mc.example.com' })).toBeUndefined();
    expect(parseOidcSettings({ OIDC_ISSUER: '', OIDC_ALLOWED_EMAILS: ' ' })).toBeUndefined();
  });
  test('should read a complete setup', () => {
    const settings = parseOidcSettings(COMPLETE)!;
    expect(settings.redirectUri.href).toBe('https://mc.example.com/api/auth/oidc/callback');
    expect([...settings.allowedEmails]).toEqual(['ann@example.com', 'bo@example.com']);
  });
  test('should refuse a half-finished setup and name what is missing', () => {
    expect(() => parseOidcSettings({ OIDC_ALLOWED_GROUPS: 'admins' })).toThrow('OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, PUBLIC_URL');
  });
  test('should refuse to let everyone in', () => {
    expect(() => parseOidcSettings({ ...COMPLETE, OIDC_ALLOWED_EMAILS: ' , ' })).toThrow('not everyone can get in');
  });
  test('should refuse addresses without https, except on localhost', () => {
    expect(() => parseOidcSettings({ ...COMPLETE, OIDC_ISSUER: 'http://auth.example.com' })).toThrow('OIDC_ISSUER must start with https://');
    expect(() => parseOidcSettings({ ...COMPLETE, PUBLIC_URL: 'mc.example.com' })).toThrow('PUBLIC_URL must be a full address');
    expect(parseOidcSettings({ ...COMPLETE, PUBLIC_URL: 'http://localhost:3000' })).toBeDefined();
  });
});
