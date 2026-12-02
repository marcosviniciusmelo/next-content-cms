import {mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {spawn, execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, '.artifacts/release');
await mkdir(output, {recursive: true});
const manager = process.env.npm_execpath;
if (!manager || !path.basename(manager).startsWith('pnpm')) throw Error('Run through pnpm release:pack.');
const jsEntry = /\.[cm]?js$/.test(manager);
const args = [...(jsEntry ? [manager] : []), '--filter', './packages/*', 'pack', '--pack-destination', output];
await new Promise((resolve, reject) => {
  const child = spawn(jsEntry ? process.execPath : manager, args, {cwd: root, env: process.env, stdio: 'inherit'});
  child.once('error', reject);
  child.once('exit', code => code === 0 ? resolve() : reject(Error(`Packing failed: ${code}`)));
});
const run = promisify(execFile);
const results = [];
for (const name of await readdir(path.join(root, 'packages'))) {
  const source = JSON.parse(await readFile(path.join(root, 'packages', name, 'package.json'), 'utf8'));
  const archive = path.join(output, `next-content-cms-${name}-${source.version}.tgz`);
  const files = (await run('tar', ['-tzf', archive])).stdout.trim().split(/\r?\n/);
  for (const required of ['package/README.md', 'package/LICENSE', 'package/package.json']) if (!files.includes(required)) throw Error(`${source.name}: archive missing ${required}`);
  if (files.some(file => /(?:^|\/)(?:node_modules|\.env[^/]*|\.npmrc|\.next|uploads)(?:\/|$)/.test(file))) throw Error(`${source.name}: unexpected private/runtime content in archive`);
  const packed = JSON.parse((await run('tar', ['-xOzf', archive, 'package/package.json'])).stdout);
  for (const section of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const range of Object.values(packed[section] ?? {})) if (/^(workspace:|file:|link:)/.test(range)) throw Error(`${source.name}: unresolved dependency protocol ${range}`);
  }
  results.push({name: packed.name, version: packed.version, archive, files: files.length});
}
await writeFile(path.join(output, 'manifest.json'), JSON.stringify({status: 'passed', packages: results}, null, 2) + '\n');
console.log(`PASS ${results.length} publishable tarballs; file allowlists and packed dependency protocols verified.`);
