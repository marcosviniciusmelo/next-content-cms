import {readFile, readdir, stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const roots = ['packages', 'apps', 'tests', 'scripts', 'examples'];
const legacy = [/@jnjcms\b/i, /\bJnJ-CMS\b/i, /\bjnj-cms\b/i, /\bJNJ_TEST_[A-Z_]+\b/];
const skippedDirectories = new Set(['node_modules', '.next', '.turbo', 'dist', '.artifacts']);
const skippedFiles = new Set(['rename-migration.md', 'check-branding.mjs']);

async function scan(directory) {
  const failures = [];
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    if (entry.isDirectory()) {
      if (!skippedDirectories.has(entry.name)) failures.push(...await scan(path.join(directory, entry.name)));
      continue;
    }
    if (skippedFiles.has(entry.name)) continue;
    if (!/\.(?:[cm]?js|mjs|ts|tsx|json|md|css|mjs|yaml|yml)$/i.test(entry.name)) continue;
    const file = path.join(directory, entry.name);
    const content = await readFile(file, 'utf8');
    for (const pattern of legacy) {
      if (pattern.test(content)) failures.push(`${path.relative(root, file)}: legacy product identifier ${pattern}`);
    }
  }
  return failures;
}

const failures = [];
for (const relative of roots) {
  const directory = path.join(root, relative);
  if (await stat(directory).then(() => true, () => false)) failures.push(...await scan(directory));
}
for (const relative of ['README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'package.json']) {
  const file = path.join(root, relative);
  const content = await readFile(file, 'utf8');
  for (const pattern of legacy) {
    if (pattern.test(content)) failures.push(`${relative}: legacy product identifier ${pattern}`);
  }
}
if (failures.length) {
  for (const failure of failures) console.error(`ERROR ${failure}`);
  process.exitCode = 1;
} else {
  console.log('PASS no legacy product identifiers in active source and documentation.');
}
