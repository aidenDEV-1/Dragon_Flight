// Parses the `x-ms-client-principal` header injected by Azure Static Web Apps.
// Never trust user identity from the request body; only this header.

export interface AuthenticatedUser {
  oid: string;
  name: string;
}

export const OID_CLAIM_TYPES = ['http://schemas.microsoft.com/identity/claims/objectidentifier', 'oid'] as const;
export const NAME_CLAIM_TYPES = ['name'] as const;
export const MAX_NAME_LENGTH = 50;
export const FALLBACK_NAME = '알 수 없음';

interface Claim {
  typ: string;
  val: string;
}

function isClaim(value: unknown): value is Claim {
  if (typeof value !== 'object' || value === null) return false;
  const c = value as Record<string, unknown>;
  return typeof c.typ === 'string' && typeof c.val === 'string';
}

function findClaim(claims: readonly Claim[], types: readonly string[]): string | undefined {
  for (const type of types) {
    const found = claims.find((claim) => claim.typ === type);
    if (found && found.val.trim() !== '') return found.val;
  }
  return undefined;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

/** The leaderboard shows real names only (D04): anything that looks like an email/UPN is never displayed. */
export function looksLikeEmail(value: string): boolean {
  return value.includes('@');
}

function displayNameCandidate(value: string | undefined): string | undefined {
  return value !== undefined && !looksLikeEmail(value) ? value : undefined;
}

function normalizeName(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  // Array.from splits by code point, so Korean / emoji surrogate pairs are never cut in half.
  const truncated = Array.from(trimmed).slice(0, MAX_NAME_LENGTH).join('');
  return truncated === '' ? FALLBACK_NAME : truncated;
}

export function parseClientPrincipal(headerValue: string | null | undefined): AuthenticatedUser | null {
  if (!headerValue) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(headerValue, 'base64').toString('utf8'));
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) return null;
  const principal = parsed as Record<string, unknown>;

  const roles = principal.userRoles;
  if (!Array.isArray(roles) || !roles.includes('authenticated')) return null;

  const claims = Array.isArray(principal.claims) ? principal.claims.filter(isClaim) : [];

  // SWA's userId is NOT the Entra oid; prefer the oid claim and only fall back to userId.
  const oid = (findClaim(claims, OID_CLAIM_TYPES) ?? nonEmptyString(principal.userId) ?? '').trim();
  if (oid === '') return null;

  // In production SWA strips claims from this header; `userDetails` carries the Entra display name
  // because staticwebapp.config.json sets "userDetailsClaim": "name".
  const name = normalizeName(
    displayNameCandidate(findClaim(claims, NAME_CLAIM_TYPES)) ?? displayNameCandidate(nonEmptyString(principal.userDetails)),
  );

  return { oid, name };
}
