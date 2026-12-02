import { readFile, lstat } from 'node:fs/promises';
import path from 'node:path';
import { parseEnv } from 'node:util';

export async function readEnvironment(directory, inherited = process.env) {
  const values = {};
  const files = [];
  for (const name of ['.env', '.env.local']) {
    const file = path.join(directory, name);
    try {
      if ((await lstat(file)).isSymbolicLink()) throw new Error('Environment symlinks require manual setup');
      const parsed = parseEnv(await readFile(file, 'utf8'));
      for (const key of ['MONGODB_URI', 'MONGODB_DATABASE', 'ENTRA_TENANT_ID', 'ENTRA_CLIENT_ID', 'ENTRA_CLIENT_SECRET', 'CMS_PUBLIC_URL', 'CMS_MEDIA_DIR']) {
        if (parsed[key] !== undefined) values[key] = parsed[key].replace(/\\\$/g, '$');
      }
      files.push(name);
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  for (const key of ['MONGODB_URI', 'MONGODB_DATABASE', 'ENTRA_TENANT_ID', 'ENTRA_CLIENT_ID', 'ENTRA_CLIENT_SECRET', 'CMS_PUBLIC_URL', 'CMS_MEDIA_DIR']) if (inherited[key] !== undefined) values[key] = inherited[key];
  return { files, values };
}

export function validateCredentials({ uri, databaseName }) {
  if (typeof uri !== 'string' || !/^mongodb(?:\+srv)?:\/\/[^\s'"`\\\x00-\x1f]+$/.test(uri)) throw new Error('Use a valid MongoDB URI; encode special characters');
  if (typeof databaseName !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(databaseName)) throw new Error('Use letters, numbers, hyphens or underscores');
}

export function serializeCredentials(credentials) {
  validateCredentials(credentials);
  const quote = value => `"${value.replaceAll('$', '\\$')}"`;
  return `MONGODB_URI=${quote(credentials.uri)}\nMONGODB_DATABASE=${quote(credentials.databaseName)}\n`;
}
