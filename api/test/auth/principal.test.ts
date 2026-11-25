import { describe, expect, it } from 'vitest';
import { FALLBACK_NAME, parseClientPrincipal } from '../../src/auth/principal';

const encode = (obj: unknown): string => Buffer.from(JSON.stringify(obj)).toString('base64');

const base = {
  identityProvider: 'aad',
  userId: 'swa-user-id',
  userDetails: 'hong@contoso.com',
  userRoles: ['anonymous', 'authenticated'],
};

describe('parseClientPrincipal', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['empty string', ''],
    ['invalid base64 garbage', 'not-base64!!'],
    ['base64 of non-json', Buffer.from('not json').toString('base64')],
  ])('returns null for %s', (_label, value) => {
    expect(parseClientPrincipal(value)).toBeNull();
  });

  it('returns null when not authenticated', () => {
    expect(parseClientPrincipal(encode({ ...base, userRoles: ['anonymous'] }))).toBeNull();
    expect(parseClientPrincipal(encode({ ...base, userRoles: undefined }))).toBeNull();
  });

  it('prefers the objectidentifier claim over userId', () => {
    const user = parseClientPrincipal(
      encode({
        ...base,
        claims: [
          { typ: 'http://schemas.microsoft.com/identity/claims/objectidentifier', val: 'entra-oid' },
          { typ: 'name', val: '홍길동' },
        ],
      }),
    );
    expect(user).toEqual({ oid: 'entra-oid', name: '홍길동' });
  });

  it('accepts the short oid claim', () => {
    const user = parseClientPrincipal(encode({ ...base, claims: [{ typ: 'oid', val: 'short-oid' }] }));
    expect(user?.oid).toBe('short-oid');
  });

  it('uses userDetails as the display name when claims are stripped (userDetailsClaim = name)', () => {
    expect(parseClientPrincipal(encode({ ...base, userDetails: '홍길동' }))).toEqual({ oid: 'swa-user-id', name: '홍길동' });
  });

  it('never displays an email: falls back when userDetails is an email/UPN', () => {
    expect(parseClientPrincipal(encode(base))).toEqual({ oid: 'swa-user-id', name: FALLBACK_NAME });
  });

  it('never displays an email from the name claim either', () => {
    const user = parseClientPrincipal(
      encode({ ...base, userDetails: '홍길동', claims: [{ typ: 'name', val: 'hong@contoso.com' }] }),
    );
    expect(user?.name).toBe('홍길동');
  });

  it('ignores malformed claims', () => {
    const user = parseClientPrincipal(encode({ ...base, claims: [{ typ: 'oid' }, 'bad', null] }));
    expect(user?.oid).toBe('swa-user-id');
  });

  it('trims the name', () => {
    const user = parseClientPrincipal(encode({ ...base, claims: [{ typ: 'name', val: '  홍길동  ' }] }));
    expect(user?.name).toBe('홍길동');
  });

  it('truncates names to 50 code points', () => {
    const longName = '가'.repeat(60);
    const user = parseClientPrincipal(encode({ ...base, claims: [{ typ: 'name', val: longName }] }));
    expect(Array.from(user!.name)).toHaveLength(50);
  });

  it('returns null when no oid can be determined', () => {
    expect(parseClientPrincipal(encode({ ...base, userId: '' }))).toBeNull();
  });

  it('uses the fallback name when nothing is available', () => {
    const user = parseClientPrincipal(encode({ ...base, userDetails: undefined }));
    expect(user?.name).toBe(FALLBACK_NAME);
  });
});
