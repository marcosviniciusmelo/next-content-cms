import { readEnvironment, validateCredentials } from './environment.mjs';
import { collectFirstUser } from './first-user.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export async function setupDefaults(directory) {
  let packageName = path.basename(path.resolve(directory));
  try {
    const manifest = JSON.parse(await readFile(path.join(directory, 'package.json'), 'utf8'));
    if (typeof manifest.name === 'string' && manifest.name.trim()) packageName = manifest.name.trim().split('/').at(-1);
  } catch {}
  const databaseName = packageName.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^[-_]+|[-_]+$/g, '').slice(0, 63) || 'next-content-cms';
  return { uri: 'mongodb://127.0.0.1:27017', databaseName };
}

export async function collectSetup(directory, prompts, inherited = process.env) {
  const environment = await readEnvironment(directory, inherited);
  let credentials;
  if (!environment.files.length) {
    const defaults = await setupDefaults(directory);
    const uri = await prompts.input({ message: 'MongoDB URI', default: defaults.uri, validate: value => {
      try { validateCredentials({ uri: value, databaseName: 'validation' }); return true; } catch (error) { return error.message; }
    } });
    const databaseName = await prompts.input({ message: 'Database name', default: defaults.databaseName, validate: value => {
      try { validateCredentials({ uri, databaseName: value }); return true; } catch (error) { return error.message; }
    } });
    credentials = { uri, databaseName };
    validateCredentials(credentials);
  }
  const pages = await prompts.confirm({ message: 'Add Pages?', default: false });
  const pageBuilder = pages ? await prompts.confirm({ message: 'Page Builder?', default: false }) : false;
  const auth = await prompts.select({ message: 'Authentication', choices: [
    { name: 'Microsoft Entra ID', value: 'entra' },
    { name: 'Email and password', value: 'local' },
  ] });
  if (!['local', 'entra'].includes(auth)) throw new Error('Choose password sign-in or Microsoft Entra, never both');
  const firstUser = auth === 'local' ? await collectFirstUser(prompts) : undefined;
  return { credentials, preferences: { pages, pageBuilder, auth }, firstUser };
}
