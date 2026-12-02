
import {
  readFile,
  writeFile,
  mkdir,
  copyFile,
  access
} from 'node:fs/promises';

import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(
  fileURLToPath(new URL('..', import.meta.url))
);

const target = path.resolve(root, '../test-cms');
const artifactDir = path.join(root, '.artifacts');
const vendorDir = path.join(target, 'vendor', 'next-content-cms');

const names = [
  'core',
  'admin',
  'db-mongodb',
  'next',
  'cli',
  'storage-local',
  'page-builder'
];

const packagePath = path.join(target, 'package.json');

const readJson = async (file) =>
  JSON.parse(await readFile(file, 'utf8'));

// Validate project structure
if (
  (await readJson(path.join(root, 'package.json'))).name !== 'next-content-cms' ||
  path.basename(target) !== 'test-cms'
) {
  throw new Error(
    'Expected a Next Content CMS workspace and a sibling test-cms project.'
  );
}

await access(packagePath);

const site = await readJson(packagePath);

if (
  !site.dependencies?.next &&
  !site.devDependencies?.next
) {
  throw new Error(
    'test-cms/package.json does not declare Next.js.'
  );
}

await mkdir(artifactDir, { recursive: true });
await mkdir(vendorDir, { recursive: true });

const pnpm =
  process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

const version = (
  await readJson(
    path.join(root, 'packages', 'core', 'package.json')
  )
).version;

// Pack all CMS packages
for (const name of names) {
  const pkg = await readJson(
    path.join(root, 'packages', name, 'package.json')
  );

  if (pkg.version !== version) {
    throw new Error(
      `Version mismatch: ${name} (${pkg.version} vs ${version})`
    );
  }

  console.log(`\nPacking @next-content-cms/${name}...`);

  const result = spawnSync(
    pnpm,
    ['pack', '--pack-destination', artifactDir],
    {
      cwd: path.join(root, 'packages', name),
      stdio: 'inherit',
      shell: process.platform === 'win32'
    }
  );

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`pnpm pack failed for ${name}`);
  }
}

// Backup consumer package.json
await copyFile(
  packagePath,
  path.join(
    target,
    'package.json.before-next-content-cms-local.bak'
  )
);

site.dependencies ??= {};
site.overrides ??= {};

// Copy packages and update dependencies
for (const name of names) {
  const filename = `next-content-cms-${name}-${version}.tgz`;

  const source = path.join(artifactDir, filename);

  await access(source);

  await copyFile(
    source,
    path.join(vendorDir, filename)
  );

  const dependency = `@next-content-cms/${name}`;

  site.dependencies[dependency] =
    `file:vendor/next-content-cms/${filename}`;

  // Resolve internal dependencies locally
  site.overrides[dependency] = `$${dependency}`;
}

site.dependencies['server-only'] ??= '^0.0.1';

await writeFile(
  packagePath,
  JSON.stringify(site, null, 2) + '\n'
);

console.log('\n================================');
console.log('Next Content CMS local packages generated');
console.log('================================');

console.log(`Version: ${version}`);
console.log(`Packages: ${names.length}`);
console.log(`Destination: ${vendorDir}`);

console.log('\nNext steps:');
console.log('cd ../test-cms');
console.log('npm install');
console.log('npx next-content-cms init --dry-run');
