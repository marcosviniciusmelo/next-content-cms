import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, copyFile, writeFile, readFile, rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import os from 'node:os';
import path from 'node:path';

const run = promisify(execFile);
async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ncc-release-'));
  t.after(async () => {
    assert.equal(path.dirname(root), os.tmpdir());
    assert.ok(path.basename(root).startsWith('ncc-release-'));
    await rm(root, {recursive: true, force: true});
  });
  await mkdir(path.join(root, 'scripts'));
  for (const script of ['configure-release.mjs', 'check-release.mjs']) await copyFile(new URL(`../scripts/${script}`, import.meta.url), path.join(root, 'scripts', script));
  await writeFile(path.join(root, 'package.json'), JSON.stringify({private: true}));
  for (const name of ['admin', 'cli', 'core', 'db-mongodb', 'next', 'page-builder', 'storage-local']) {
    const dir = path.join(root, 'packages', name);
    await mkdir(path.join(dir, 'dist'), {recursive: true});
    for (const [file, text] of [['README.md', 'Fixture package'], ['LICENSE', 'MIT'], ['dist/index.js', 'export {};'], ['dist/index.d.ts', 'export {};']]) await writeFile(path.join(dir, file), text);
    await writeFile(path.join(dir, 'package.json'), JSON.stringify({name: `@next-content-cms/${name}`, version: '1.0.0', description: 'Release validation fixture', license: 'MIT', engines: {node: '>=22.23.4'}, publishConfig: {access: 'public', registry: 'https://registry.npmjs.org/'}, files: ['dist'], exports: {'.': {import: './dist/index.js', types: './dist/index.d.ts'}}}));
  }
  return root;
}
test('release metadata configuration unblocks strict checks without publishing', async t => {
  const root = await fixture(t);
  const check = path.join(root, 'scripts/check-release.mjs');
  await assert.rejects(run(process.execPath, [check]), error => error.code === 1 && error.stderr.includes('real public repository'));
  assert.match((await run(process.execPath, [check, '--local'])).stdout, /metadata still pending/);
  await run(process.execPath, [path.join(root, 'scripts/configure-release.mjs'), 'https://github.com/example-owner/cms-fixture']);
  assert.match((await run(process.execPath, [check])).stdout, /PASS package release contracts/);
  const pkg = JSON.parse(await readFile(path.join(root, 'packages/core/package.json'), 'utf8'));
  assert.equal(pkg.repository.directory, 'packages/core');
  assert.equal(pkg.bugs.url, 'https://github.com/example-owner/cms-fixture/issues');
  await rm(path.join(root, 'packages/core/dist/index.js'));
  await assert.rejects(run(process.execPath, [check]), error => error.code === 1 && error.stderr.includes('missing ./dist/index.js'));
});
test('release configuration refuses credential-bearing URLs before modifying files', async t => {
  const root = await fixture(t);
  const file = path.join(root, 'package.json');
  const before = await readFile(file, 'utf8');
  await assert.rejects(run(process.execPath, [path.join(root, 'scripts/configure-release.mjs'), 'https://user:synthetic-secret@github.com/example-owner/cms-fixture']));
  assert.equal(await readFile(file, 'utf8'), before);
});
