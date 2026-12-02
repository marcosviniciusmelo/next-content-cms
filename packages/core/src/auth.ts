import { createHash, randomBytes } from 'node:crypto';
import { verify } from '@node-rs/argon2';
import { CMSError } from './errors.js';
import type { CMSIdentity,CMSRole, DatabaseAdapter, LocalAuthAdapter } from './types.js';
import {roleCapabilities} from './access.js';
export { createRequestContext } from './context.js';
import { supportsLocalAuth } from './types.js';

const loginLimit = 5;
const loginWindowMs = 15 * 60 * 1000;
const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;
// A valid Argon2id hash of a fixed non-secret value keeps unknown-user checks comparable to known-user checks.
const absentPasswordHash = '$argon2id$v=19$m=19456,t=2,p=1$bG9jYWwtYXV0aC1kdW1teQ$LKixbc7oE6d8KSDT1WVwFSL9pV0iHvpGhSIyHLF2qK0';

export class AuthenticationError extends CMSError {
  constructor(code: 'AUTH_INVALID_CREDENTIALS' | 'AUTH_RATE_LIMITED' | 'AUTH_UNAVAILABLE', message: string, public readonly retryAfterSeconds?: number) { super(code, message); this.name = 'AuthenticationError'; }
}

export interface LocalLoginInput { readonly email: string; readonly password: string; readonly clientAddress: string; readonly now?: Date }
export interface LocalLoginResult { readonly sessionToken: string; readonly identity: CMSIdentity; readonly expiresAt: Date }

function authAdapter(database: DatabaseAdapter): DatabaseAdapter & LocalAuthAdapter {
  if (!supportsLocalAuth(database)) throw new AuthenticationError('AUTH_UNAVAILABLE', 'Local authentication is not configured for this database adapter');
  return database;
}
function normalizedEmail(value: string): string {
  const email = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new AuthenticationError('AUTH_INVALID_CREDENTIALS', 'Invalid email or password');
  return email;
}
function validPassword(value: string): boolean { return typeof value === 'string' && value.length > 0 && Buffer.byteLength(value, 'utf8') <= 1024; }
function rateLimitKey(clientAddress: string, email: string): string {
  if (typeof clientAddress !== 'string' || clientAddress.length === 0 || clientAddress.length > 200) throw new AuthenticationError('AUTH_INVALID_CREDENTIALS', 'Invalid email or password');
  return createHash('sha256').update(`${clientAddress}\0${email}`).digest('hex');
}
function identity(user: Readonly<{ id: string; email: string; role: CMSRole;groups?:readonly string[] }>): CMSIdentity {
  // Compatibility migration: persisted legacy authors receive editor capabilities on next login.
  const role=(user.role as string)==='author'?'editor':user.role;
  return Object.freeze({ id: user.id, email: user.email, role, capabilities: roleCapabilities(role),...(user.groups?{groups:Object.freeze([...user.groups])}:{}) });
}
export function sessionTokenHash(token: string): string { return createHash('sha256').update(token).digest('hex'); }

export async function loginWithLocalPassword(database: DatabaseAdapter, input: LocalLoginInput): Promise<LocalLoginResult> {
  const adapter = authAdapter(database);
  const email = normalizedEmail(input.email);
  if (!validPassword(input.password)) throw new AuthenticationError('AUTH_INVALID_CREDENTIALS', 'Invalid email or password');
  const now = input.now ?? new Date();
  const key = rateLimitKey(input.clientAddress, email);
  const rate = await adapter.consumeLoginRateLimit({ key, now, limit: loginLimit, windowMs: loginWindowMs });
  if (!rate.allowed) throw new AuthenticationError('AUTH_RATE_LIMITED', 'Too many login attempts; try again later', rate.retryAfterSeconds);
  const user = await adapter.findLocalUserByEmail(email);
  const passwordMatches = await verify(user?.passwordHash ?? absentPasswordHash, input.password).catch(() => false);
  if (!user || !passwordMatches) throw new AuthenticationError('AUTH_INVALID_CREDENTIALS', 'Invalid email or password');
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(now.getTime() + sessionLifetimeMs);
  await adapter.createLocalSession({ tokenHash: sessionTokenHash(token), userId: user.id, expiresAt,credentialHash:sessionTokenHash(user.passwordHash) });
  await adapter.clearLoginRateLimit(key);
  return Object.freeze({ sessionToken: token, identity: identity(user), expiresAt });
}
export async function resolveLocalSession(database: DatabaseAdapter, token: string | null | undefined, now = new Date()): Promise<CMSIdentity | null> {
  if (!token || typeof token !== 'string' || token.length > 512) return null;
  const user = await authAdapter(database).findLocalSession(sessionTokenHash(token), now);
  return user ? identity(user) : null;
}
export async function logoutLocalSession(database: DatabaseAdapter, token: string | null | undefined): Promise<void> {
  if (!token || typeof token !== 'string' || token.length > 512) return;
  await authAdapter(database).revokeLocalSession(sessionTokenHash(token));
}
