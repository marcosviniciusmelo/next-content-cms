import {readFile, readdir, access} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const local = process.argv.includes('--local');
const problems = [];
const pending = [];
const rootManifest = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
if (!rootManifest.private) problems.push('Workspace root must remain private.');
let version;
function targets(value) {
  if (typeof value === 'string') return [value];
  return Object.values(value ?? {}).flatMap(targets);
}
function publicURL(value) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value.replace(/^git\+/, ''));
    return url.protocol === 'https:' && !url.username && !url.password && !['localhost', '127.0.0.1', 'example.com'].includes(url.hostname) && url.pathname !== '/';
  } catch {return false;}
}
for (const name of await readdir(path.join(root, 'packages'))) {
  const dir = path.join(root, 'packages', name);
  const pkg = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'));
  version ??= pkg.version;
  if (pkg.version !== version) problems.push(`${pkg.name}: package versions must match.`);
  if (pkg.private || !pkg.name.startsWith('@next-content-cms/')) problems.push(`${name}: expected a public CMS package.`);
  if (!pkg.description || !pkg.license || !pkg.engines?.node) problems.push(`${pkg.name}: missing description, license or Node engine.`);
  if (pkg.publishConfig?.access !== 'public' || pkg.publishConfig?.registry !== 'https://registry.npmjs.org/') problems.push(`${pkg.name}: explicit public npm registry configuration required.`);
  if (!Array.isArray(pkg.files) || !pkg.files.length || pkg.files.some(file => !['dist', 'src', 'styles.css'].includes(file))) problems.push(`${pkg.name}: unexpected package file allowlist.`);
  for (const relative of ['README.md', 'LICENSE', ...targets(pkg.exports), ...Object.values(pkg.bin ?? {})]) {
    if (!relative.startsWith('.') && !['README.md', 'LICENSE'].includes(relative)) problems.push(`${pkg.name}: export/bin target must be relative: ${relative}`);
    try {await access(path.join(dir, relative));}
    catch {problems.push(`${pkg.name}: missing ${relative}; build before release checks.`);}
  }
  for (const [dependency, range] of Object.entries(pkg.dependencies ?? {})) {
    if (/^(file:|link:)/.test(range)) problems.push(`${pkg.name}: local runtime dependency ${dependency}.`);
    if (dependency.startsWith('@next-content-cms/') && range !== 'workspace:*') problems.push(`${pkg.name}: internal dependencies must use workspace:* before packing.`);
  }
  for (const relative of Object.values(pkg.bin ?? {})) {
    if (!(await readFile(path.join(dir, relative), 'utf8')).startsWith('#!/usr/bin/env node')) problems.push(`${pkg.name}: CLI requires a Node shebang.`);
  }
  if (pkg.repository?.type !== 'git' || !publicURL(pkg.repository?.url) || pkg.repository.directory !== `packages/${name}` || !publicURL(pkg.homepage) || !publicURL(pkg.bugs?.url)) pending.push(`${pkg.name}: real public repository, directory, homepage and issue URL.`);
}
for (const message of problems) console.error(`ERROR ${message}`);
for (const message of pending) console[local ? 'warn' : 'error'](`${local ? 'PENDING' : 'ERROR'} ${message}`);
if (problems.length || (!local && pending.length)) process.exitCode = 1;
else console.log(`PASS package release contracts${pending.length ? '; public repository metadata still pending' : ''}.`);
