import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hash, Algorithm } from '@node-rs/argon2';
import { createRequestContext, loginWithLocalPassword, logoutLocalSession, resolveLocalSession, sessionTokenHash } from '../packages/core/dist/auth.js';

test('request contexts snapshot caller-owned identities, capabilities and time',()=>{
 const identity={id:'author',email:'author@example.test',role:'author',capabilities:['cms:read-own']};
 const now=new Date('2026-01-01T00:00:00Z');
 const context=createRequestContext({identity,now});
 identity.id='root';identity.role='root';identity.capabilities.push('cms:admin');now.setFullYear(2030);
 assert.equal(context.identity.id,'author');assert.equal(context.identity.role,'author');
 assert.deepEqual(context.capabilities,['cms:read-own']);assert.ok(Object.isFrozen(context.identity));
 context.now.setFullYear(2040);assert.equal(context.now.toISOString(),'2026-01-01T00:00:00.000Z');
});

async function fixture() {
  const passwordHash = await hash('correct horse battery staple', { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 });
  const users = new Map([['root@example.test', { id: 'root', email: 'root@example.test', passwordHash, role: 'root' }]]);
  const sessions = new Map(); const limits = new Map();
  return { name: 'test', connect: async () => {}, ping: async () => {}, close: async () => {},
    async findLocalUserByEmail(email) { return users.get(email) ?? null; },
    async createLocalSession(session) { sessions.set(session.tokenHash, session); },
    async findLocalSession(tokenHash, now) { const session = sessions.get(tokenHash); return session && session.expiresAt > now ? [...users.values()].find(user => user.id === session.userId) ?? null : null; },
    async revokeLocalSession(tokenHash) { sessions.delete(tokenHash); },
    async consumeLoginRateLimit({ key, now, limit, windowMs }) { const active = limits.get(key); const item = !active || active.expiresAt <= now ? { count: 0, expiresAt: new Date(now.getTime() + windowMs) } : active; item.count++; limits.set(key, item); return item.count <= limit ? { allowed: true, retryAfterSeconds: 0 } : { allowed: false, retryAfterSeconds: Math.ceil((item.expiresAt - now) / 1000) }; },
    async clearLoginRateLimit(key) { limits.delete(key); }, sessions, limits };
}
test('local login returns only an opaque session token and resolves an immutable request identity', async () => {
  const database = await fixture();
  const login = await loginWithLocalPassword(database, { email: ' ROOT@example.test ', password: 'correct horse battery staple', clientAddress: '127.0.0.1' });
  assert.equal(login.identity.email, 'root@example.test'); assert.equal(login.sessionToken.length > 30, true);
  assert.equal(database.sessions.has(login.sessionToken), false, 'raw token is never persisted'); assert.equal(database.sessions.has(sessionTokenHash(login.sessionToken)), true);
  const resolved = await resolveLocalSession(database, login.sessionToken); assert.deepEqual(resolved, login.identity);
  const context = createRequestContext({ identity: resolved }); assert.equal(context.identity?.id, 'root'); assert.ok(Object.isFrozen(context)); assert.ok(Object.isFrozen(context.capabilities));
  await logoutLocalSession(database, login.sessionToken); assert.equal(await resolveLocalSession(database, login.sessionToken), null);
});
test('local login denies invalid credentials and shares a bounded database-backed rate limit', async () => {
  const database = await fixture(); const input = { email: 'root@example.test', password: 'wrong-password', clientAddress: '192.0.2.1' };
  for (let count = 0; count < 5; count++) await assert.rejects(loginWithLocalPassword(database, input), error => error.code === 'AUTH_INVALID_CREDENTIALS');
  await assert.rejects(loginWithLocalPassword(database, input), error => error.code === 'AUTH_RATE_LIMITED' && error.retryAfterSeconds > 0);
  await assert.rejects(loginWithLocalPassword(database, { ...input, email: 'missing@example.test' }), error => error.code === 'AUTH_INVALID_CREDENTIALS');
});
