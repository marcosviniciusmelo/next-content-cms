import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { collectSetup } from '../packages/cli/src/setup.mjs';
import { install, doctor } from '../packages/cli/src/installer.mjs';
import { readEnvironment, serializeCredentials } from '../packages/cli/src/environment.mjs';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

async function fixture(t, src = false) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ncc-wizard-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, src ? 'src/app' : 'app'), { recursive: true });
  await writeFile(path.join(root, 'tsconfig.json'), '{}');
  await writeFile(path.join(root, 'package.json'), JSON.stringify({ name: '@example/my-test-app', dependencies: { next: '16.4.6', react: '19.3.1', 'react-dom': '19.3.1' } }));
  return root;
}
function prompts(answers) {
  const calls = [];
  const take = (type, options) => { calls.push([type, options.message]); const value = answers.shift(); if (options.validate) assert.equal(options.validate(value), true); return value; };
  return { calls, password: async options => take('password', options), input: async options => take('input', options), confirm: async options => take('confirm', options), select: async options => take('select', options) };
}
const credentials = { uri: 'mongodb://user:secret$canary@localhost:27017/?appName=setup', databaseName: 'example_db' };
const firstUser = { email: 'root@example.test', password: 'first-user-private-canary' };

for (const src of [false, true]) test(`wizard writes private env, registers Pages, records pending features and retains three route files (${src})`, async t => {
  const root = await fixture(t, src);
  const ui = prompts([credentials.uri, credentials.databaseName, true, true, 'local', firstUser.email, firstUser.password]);
  const before = await readdir(root);
  const setup = await collectSetup(root, ui, {});
  assert.deepEqual(await readdir(root), before, 'questions make no writes');
  assert.deepEqual(ui.calls.map(call => call[0]), ['input', 'input', 'confirm', 'confirm', 'select', 'input', 'password']);
  const preview = await install(root, { setup });
  assert.deepEqual(await readdir(root), before, 'preview makes no writes');
  for (const secret of [credentials.uri, 'secret$canary',firstUser.password,firstUser.email]) assert.ok(!JSON.stringify(preview).includes(secret));
  const result = await install(root, { setup, apply: true });
  assert.equal(result.files.filter(file => file.includes('(cms)')).length, 3);
  const environment = await readEnvironment(root, {});
  assert.equal(environment.values.MONGODB_URI, credentials.uri);
  assert.equal(environment.values.MONGODB_DATABASE, credentials.databaseName);
  assert.deepEqual(environment.files, ['.env.local']);
  assert.ok((await readFile(path.join(root, '.gitignore'), 'utf8')).includes('/.env.local'));
  const manifest = await readFile(path.join(root, '.next-content-cms/installation.json'), 'utf8');
  assert.ok(!manifest.includes('.env.local'), 'private values/checksums are not committed to manifest');
  assert.ok(!manifest.includes('secret'));
  const preferences = JSON.parse(await readFile(path.join(root, '.next-content-cms/setup.json'), 'utf8'));
  assert.equal(preferences.auth.provider, 'local');
  assert.equal(preferences.auth.status, 'local-ready');
  assert.equal(preferences.pageBuilder.requested, true);
  assert.ok((await readFile(path.join(root, 'cms.config.ts'), 'utf8')).includes('collections: [Pages]'));
  const layout=result.files.find(file=>file.endsWith('/admin/layout.tsx'));
  assert.ok((await readFile(path.join(root,layout),'utf8')).includes("@next-content-cms/page-builder/styles.css"),'builder CSS belongs to the persistent admin layout');
  assert.ok((await readFile(path.join(root, src ? 'src/cms/collections/Pages.ts' : 'cms/collections/Pages.ts'), 'utf8')).includes("slug: 'pages'"));
  assert.equal((await doctor(root)).status, 'ok');
  await writeFile(path.join(root, '.env.local'), 'MONGODB_URI=mongodb://rotated:password@localhost\nMONGODB_DATABASE=rotated\n');
  assert.equal((await install(root)).status, 'unchanged', 'rotating secrets does not break ownership checks');
});

for (const file of ['.env', '.env.local']) test(`existing ${file} is preserved and database questions are skipped`, async t => {
  const root = await fixture(t); const content = 'MONGODB_URI=mongodb://existing\nMONGODB_DATABASE=existing\nOTHER=preserved\n';
  await writeFile(path.join(root, file), content);
  const ui = prompts([false, 'local', firstUser.email, firstUser.password]); const setup = await collectSetup(root, ui, {});
  assert.equal(setup.credentials, undefined);
  assert.deepEqual(ui.calls.map(call => call[0]), ['confirm', 'select', 'input', 'password']);
  await install(root, { setup, apply: true });
  assert.equal(await readFile(path.join(root, file), 'utf8'), content);
  assert.equal(setup.preferences.pageBuilder, false);
});

test('environment precedence is process > local > env and never mutates process environment', async t => {
  const root = await fixture(t);
  await writeFile(path.join(root, '.env'), 'MONGODB_DATABASE=base\n');
  await writeFile(path.join(root, '.env.local'), 'MONGODB_DATABASE=local\n');
  assert.equal((await readEnvironment(root, {})).values.MONGODB_DATABASE, 'local');
  assert.equal((await readEnvironment(root, { MONGODB_DATABASE: 'process' })).values.MONGODB_DATABASE, 'process');
});
test('invalid credentials and impossible builder selection cause no file writes', async t => {
  const root = await fixture(t); const before = await readdir(root);
  assert.throws(() => serializeCredentials({ uri: 'mongodb://host\nINJECTION=yes', databaseName: 'db' }));
  assert.throws(() => serializeCredentials({ ...credentials, databaseName: '../db' }));
  await assert.rejects(install(root, { apply: true, setup: { preferences: { pages: false, pageBuilder: true, auth: 'local' } } }), /Invalid setup/);
  assert.deepEqual(await readdir(root), before);
});
test('cancellation and environment races preserve existing files', async t => {
  const root = await fixture(t); const before = await readdir(root);
  await assert.rejects(collectSetup(root, { input: async () => { throw Error('cancel'); } }, {}), /cancel/);
  assert.deepEqual(await readdir(root), before);
  const ui = prompts([credentials.uri, credentials.databaseName, false, 'entra']);
  const setup = await collectSetup(root, ui, {});
  await writeFile(path.join(root, '.env'), 'OTHER=existing\n');
  await assert.rejects(install(root, { apply: true, setup }), /Environment files appeared/);
  assert.equal(await readFile(path.join(root, '.env'), 'utf8'), 'OTHER=existing\n');
  await assert.rejects(readFile(path.join(root, 'cms.config.ts')));
});

test('generated credentials preserve literal dollar signs in Next.js environment loading', async t => {
  const root = await fixture(t);
  await writeFile(path.join(root, '.env.local'), serializeCredentials(credentials));
  const fromPlayground = createRequire(new URL('../apps/playground/package.json', import.meta.url));
  const fromNext = createRequire(fromPlayground.resolve('next/package.json'));
  const loader = fromNext.resolve('@next/env');
  const script = `const {loadEnvConfig}=require(process.argv[1]); loadEnvConfig(process.argv[2], true, {info(){},error(){throw Error('env load failed')}}, true); process.stdout.write(JSON.stringify({uri:process.env.MONGODB_URI,databaseName:process.env.MONGODB_DATABASE}));`;
  const env = { ...process.env }; delete env.MONGODB_URI; delete env.MONGODB_DATABASE;
  const result = await promisify(execFile)(process.execPath, ['-e', script, loader, root], { env });
  assert.deepEqual(JSON.parse(result.stdout), credentials);
});
