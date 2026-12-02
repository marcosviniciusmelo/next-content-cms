import { readEnvironment } from './environment.mjs';

export function validateFirstUser(user) {
  if (typeof user?.email !== 'string' || user.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email.trim())) throw new Error('Enter a valid email');
  if (typeof user.password !== 'string' || Array.from(user.password).length < 12 || Buffer.byteLength(user.password, 'utf8') > 1024) throw new Error('Use 12+ characters (max 1024 bytes)');
}

export async function collectFirstUser(prompts) {
  const email = (await prompts.input({ message: 'Admin email', validate: email => {
    try { validateFirstUser({ email, password: 'validation-password' }); return true; } catch (error) { return error.message; }
  } })).trim().toLowerCase();
  const password = await prompts.password({ message: 'Admin password', mask: '*', validate: password => {
    try { validateFirstUser({ email, password }); return true; } catch (error) { return error.message; }
  } });
  const user = { email, password }; validateFirstUser(user); return user;
}

export async function createFirstUser(directory, user, databaseCredentials) {
  validateFirstUser(user);
  const { values } = await readEnvironment(directory);
  const uri = databaseCredentials?.uri ?? values.MONGODB_URI ?? '';
  const databaseName = databaseCredentials?.databaseName ?? values.MONGODB_DATABASE ?? '';
  if (!uri || !databaseName) throw new Error('Set MONGODB_URI and MONGODB_DATABASE');
  const { hash, Algorithm } = await import('@node-rs/argon2');
  const { mongodbAdapter } = await import('@next-content-cms/db-mongodb');
  const database = mongodbAdapter({ uri, databaseName, reuse: false });
  if (typeof database.bootstrapRoot !== 'function') throw new Error('Update @next-content-cms/db-mongodb to 0.1.1');
  try {
    const passwordHash = await hash(user.password, { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 });
    const created = await database.bootstrapRoot({ email: user.email.trim().toLowerCase(), passwordHash });
    return { created };
  } finally { await database.close(); }
}
