import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const artifactDirectory = join(process.cwd(), '.artifacts');
const budgets = new Map([
  ['next-content-cms-admin-', 96 * 1024],
  ['next-content-cms-cli-', 24 * 1024],
  ['next-content-cms-core-', 56 * 1024],
  ['next-content-cms-db-mongodb-', 16 * 1024],
  ['next-content-cms-next-', 24 * 1024],
  ['next-content-cms-page-builder-', 96 * 1024],
  ['next-content-cms-storage-local-', 8 * 1024],
]);

const artifacts = await readdir(artifactDirectory);
let failed = false;

for (const [prefix, budget] of budgets) {
  const matches = artifacts.filter((name) => name.startsWith(prefix) && name.endsWith('.tgz'));
  const latest = (await Promise.all(matches.map(async (name) => ({
    name,
    modified: (await stat(join(artifactDirectory, name))).mtimeMs,
  })))).sort((left, right) => right.modified - left.modified)[0]?.name;
  if (!latest) {
    console.error(`Missing packed artifact for ${prefix}`);
    failed = true;
    continue;
  }

  const size = (await stat(join(artifactDirectory, latest))).size;
  const status = size <= budget ? 'ok' : 'over budget';
  console.log(`${status.padEnd(11)} ${latest}: ${size} B / ${budget} B`);
  failed ||= size > budget;
}

if (failed) process.exitCode = 1;
