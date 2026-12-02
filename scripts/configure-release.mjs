import {readFile, writeFile, readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const value = process.argv.slice(2).find(argument => argument !== '--');
if (!value) throw Error('Usage: pnpm release:repository <real public GitHub repository URL>');
const url = new URL(value);
if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password || url.search || url.hash || !/^\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+\/?$/.test(url.pathname)) throw Error('Use an HTTPS GitHub repository URL without credentials, query or fragment.');
const repository = value.replace(/\/$/, '').replace(/\.git$/, '');
for (const directory of ['', ...(await readdir(path.join(root, 'packages'))).map(name => `packages/${name}`)]) {
  const file = path.join(root, directory, 'package.json');
  const pkg = JSON.parse(await readFile(file, 'utf8'));
  pkg.repository = {type: 'git', url: `git+${repository}.git`, ...(directory ? {directory} : {})};
  pkg.homepage = `${repository}#readme`;
  pkg.bugs = {url: `${repository}/issues`};
  await writeFile(file, JSON.stringify(pkg, null, 2) + '\n');
}
console.log('Configured repository metadata for the workspace and seven packages. Run pnpm release:check.');
