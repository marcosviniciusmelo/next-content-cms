import { MongoClient, MongoServerError } from 'mongodb';
import {createHash} from 'node:crypto';
import type { ContentAdapter, DatabaseAdapter, LocalAuthAdapter, LocalSessionRecord, LocalUserRecord } from '@next-content-cms/core/types';
import { createContentAdapter } from './content.js';
import {systemAdapter} from './system.js';
import type {SystemAdapter} from '@next-content-cms/core/types';
import {CMSError} from '@next-content-cms/core';
import type {CMSRole,UserAdministrationAdapter} from '@next-content-cms/core/types';

const registryKey = Symbol.for('@next-content-cms/mongodb/adapters');
const globals = globalThis as typeof globalThis & { [registryKey]?: Map<string, DatabaseAdapter> };
const registry = globals[registryKey] ??= new Map();
export function mongodbAdapter(options: { uri: string; databaseName: string; reuse?: boolean }): DatabaseAdapter & LocalAuthAdapter & ContentAdapter & UserAdministrationAdapter & SystemAdapter {
  const key = JSON.stringify([options.uri, options.databaseName]);
  const existing = options.reuse === false ? undefined : registry.get(key);
  if (existing) return existing as DatabaseAdapter & LocalAuthAdapter & ContentAdapter & UserAdministrationAdapter & SystemAdapter;
  let client: MongoClient | undefined;
  let pending: Promise<MongoClient> | undefined;
  let closing: Promise<void> | undefined;
  const connect = (): Promise<MongoClient> => {
    if (closing) return Promise.reject(new Error('Database adapter is closing'));
    if (pending) return pending;
    if (!options.uri || !options.databaseName) return Promise.reject(new Error('MongoDB URI and database name are required'));
    pending = (async () => {
      let candidate: MongoClient | undefined;
      try {
        candidate = new MongoClient(options.uri, { serverSelectionTimeoutMS: 5000, maxPoolSize: 10 });
        await candidate.connect(); client = candidate; return candidate;
      } catch {
        await candidate?.close(); throw new Error('MongoDB connection failed; check server environment and connectivity');
      }
    })().catch(error => { pending = undefined; throw error; });
    return pending;
  };
  type UserDocument = { _id: string; email: string; passwordHash: string; role: CMSRole; groups?:readonly string[]; createdAt: Date };
  type SessionDocument = { _id: string; tokenHash: string; userId: string; expiresAt: Date; createdAt: Date;credentialHash?:string;groups?:readonly string[];role?:Exclude<CMSRole,'root'> };
  type RateLimitDocument = { _id: string; count: number; expiresAt: Date };
  const database = async () => {
    const active = await connect();
    return active.db(options.databaseName);
  };
  const adapter: DatabaseAdapter & LocalAuthAdapter & ContentAdapter & UserAdministrationAdapter & SystemAdapter = {
    ...createContentAdapter(database),
    ...systemAdapter(database),
    name: 'mongodb',
    async connect() { await connect(); },
    async ping() {
      const active = await connect();
      try { await active.db(options.databaseName).command({ ping: 1 }); }
      catch { throw new Error('MongoDB health check failed'); }
    },
    async bootstrapRoot(user) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email) || !user.passwordHash.startsWith('$argon2id$v=19$')) throw new Error('Invalid first user');
      const active = await connect();
      try {
        await active.db(options.databaseName).collection<UserDocument>('_next-content-cms_users').insertOne({
          _id: 'root', email: user.email.trim().toLowerCase(), passwordHash: user.passwordHash, role: 'root', createdAt: new Date(),
        });
        return true;
      } catch (error) {
        if (error instanceof MongoServerError && error.code === 11000) return false;
        throw new Error('First user creation failed');
      }
    },
    async findLocalUserByEmail(email): Promise<LocalUserRecord | null> {
      const user = await (await database()).collection<UserDocument>('_next-content-cms_users').findOne({ email }, { projection: { _id: 1, email: 1, passwordHash: 1, role: 1 } });
      return user ? { id: user._id, email: user.email, passwordHash: user.passwordHash, role: user.role,...(user.groups?{groups:user.groups}:{}) } : null;
    },
    async findLocalUserByID(id){const user=await (await database()).collection<UserDocument>('_next-content-cms_users').findOne({_id:id});return user?{id:user._id,email:user.email,passwordHash:user.passwordHash,role:user.role,...(user.groups?{groups:user.groups}:{})}:null;},
    async resetLocalPassword(id,passwordHash,expectedPasswordHash){
      const db=await database();const result=await db.collection<UserDocument>('_next-content-cms_users').updateOne({_id:id,...(expectedPasswordHash?{passwordHash:expectedPasswordHash}:{})},{$set:{passwordHash}});
      if(result.matchedCount)await db.collection<SessionDocument>('_next-content-cms_sessions').deleteMany({userId:id});return result.matchedCount===1;
    },
    async createLocalSession(session: LocalSessionRecord) {
      const db = await database();
      await db.collection<SessionDocument>('_next-content-cms_sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      await db.collection<SessionDocument>('_next-content-cms_sessions').insertOne({ _id: session.tokenHash, ...session, createdAt: new Date() });
    },
    async findLocalSession(tokenHash, now): Promise<LocalUserRecord | null> {
      const db = await database();
      const session = await db.collection<SessionDocument>('_next-content-cms_sessions').findOne({ _id: tokenHash, expiresAt: { $gt: now } });
      if (!session) return null;
      const user = await db.collection<UserDocument>('_next-content-cms_users').findOne({ _id: session.userId }, { projection: { _id: 1, email: 1, passwordHash: 1, role: 1 } });
      if(user&&session.credentialHash&&session.credentialHash!==createHash('sha256').update(user.passwordHash).digest('hex'))return null;
      return user ? { id: user._id, email: user.email, passwordHash: user.passwordHash, role: session.role??user.role,...(session.groups?{groups:session.groups}:{}) } : null;
    },
    async revokeLocalSession(tokenHash) { await (await database()).collection<SessionDocument>('_next-content-cms_sessions').deleteOne({ _id: tokenHash }); },
    async consumeLoginRateLimit(input) {
      const db = await database();
      const collection = db.collection<RateLimitDocument>('_next-content-cms_login_rate_limits');
      await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      const expiresAt = new Date(input.now.getTime() + input.windowMs);
      const consume = async (): Promise<{ allowed: boolean; retryAfterSeconds: number }> => {
        try {
          await collection.updateOne({ _id: input.key }, { $setOnInsert: { count: 0, expiresAt } }, { upsert: true });
          const result = await collection.findOneAndUpdate(
            { _id: input.key, $or: [{ expiresAt: { $lte: input.now } }, { count: { $lt: input.limit } }] },
            [{ $set: { count: { $cond: [{ $lte: ['$expiresAt', input.now] }, 1, { $add: ['$count', 1] }] }, expiresAt: { $cond: [{ $lte: ['$expiresAt', input.now] }, expiresAt, '$expiresAt'] } } }],
            { returnDocument: 'after' },
          );
          if (result) return { allowed: true, retryAfterSeconds: 0 };
          const current = await collection.findOne({ _id: input.key });
          return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(((current?.expiresAt.getTime() ?? input.now.getTime()) - input.now.getTime()) / 1000)) };
        } catch (error) {
          if (error instanceof MongoServerError && error.code === 11000) return consume();
          throw new Error('Login rate limit failed');
        }
      };
      return consume();
    },
    async clearLoginRateLimit(key) { await (await database()).collection<RateLimitDocument>('_next-content-cms_login_rate_limits').deleteOne({ _id: key }); },
    async listLocalUsers(options){
      const db=await database();const collection=db.collection<UserDocument>('_next-content-cms_users');
      const [users,totalDocs]=await Promise.all([collection.find({},{projection:{email:1,role:1}}).sort({email:1}).skip(options.offset).limit(options.limit).toArray(),collection.countDocuments()]);
      return {users:users.map(user=>({id:user._id,email:user.email,role:user.role,...(user.groups?{groups:user.groups}:{})})),totalDocs};
    },
    async insertLocalUser(user){
      const db=await database();const collection=db.collection<UserDocument>('_next-content-cms_users');
      try{await collection.createIndex({email:1},{unique:true});await collection.insertOne({_id:user.id,email:user.email,role:user.role,passwordHash:user.passwordHash,...(user.groups?{groups:user.groups}:{}),createdAt:new Date()});}
      catch(error){if(error instanceof MongoServerError&&error.code===11000)throw new CMSError('CONFLICT','Email already exists');throw new CMSError('DATABASE_UNAVAILABLE','User storage is unavailable');}
    },
    async changeLocalUserRole(id,role){if(id==='root')return false;return (await (await database()).collection<UserDocument>('_next-content-cms_users').updateOne({_id:id},{$set:{role}})).matchedCount===1;},
    async changeLocalUserGroups(id,groups){if(id==='root')return false;return (await (await database()).collection<UserDocument>('_next-content-cms_users').updateOne({_id:id},{$set:{groups:[...groups]}})).matchedCount===1;},
    async deleteLocalUser(id){if(id==='root')return false;const db=await database();const result=await db.collection<UserDocument>('_next-content-cms_users').deleteOne({_id:id});await db.collection<SessionDocument>('_next-content-cms_sessions').deleteMany({userId:id});return result.deletedCount===1;},
    close() {
      if (closing) return closing;
      closing = (async () => {
        try { await pending?.catch(() => undefined); await client?.close(); }
        finally { pending = undefined; client = undefined; closing = undefined; }
      })();
      return closing;
    },
  };
  if (options.reuse !== false) registry.set(key, adapter);
  return adapter;
}
