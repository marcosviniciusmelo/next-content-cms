import { readFile, writeFile, mkdir, readdir, lstat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import semver from 'semver';
import { readEnvironment, serializeCredentials } from './environment.mjs';

const exists = async p => { try { await lstat(p); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; } };
const hash = text => createHash('sha256').update(text).digest('hex');
const mountPattern = /^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/;
const packages = ['core', 'admin', 'next', 'db-mongodb', 'storage-local'];
const releaseVersion=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
export async function inspectProject(directory) {
  const root = path.resolve(directory);
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const deps = { ...pkg.devDependencies, ...pkg.dependencies };
  for (const [name, range] of [['next', '~16.4.6'], ['react', '~19.3.1'], ['react-dom', '~19.3.1']]) {
    const declared = deps[name];
    if (!declared || !semver.validRange(declared) || !semver.subset(declared, range)) throw new Error(`Use an explicit compatible ${name} range within ${range}; no automatic host upgrades`);
  }
  const roots = [];
  for (const candidate of ['app', 'src/app']) if (await exists(path.join(root, candidate))) roots.push(candidate);
  if (roots.length !== 1) throw new Error('Expected exactly one App Router root: app/ or src/app/');
  if (!await exists(path.join(root, 'tsconfig.json'))) throw new Error('TypeScript tsconfig.json is required');
  for (const file of ['next.config.ts','next.config.js','next.config.mjs']) {
    const target = path.join(root,file);
    if (await exists(target) && /output\s*:\s*['"]export['"]/.test(await readFile(target,'utf8'))) throw new Error('Static export cannot host the CMS; use a Node.js Next.js deployment');
  }
  const locks = [];
  for (const [file, manager] of [['pnpm-lock.yaml','pnpm'], ['package-lock.json','npm'], ['yarn.lock','yarn'], ['bun.lock','bun']]) if (await exists(path.join(root,file))) locks.push(manager);
  if (locks.length > 1) throw new Error('Multiple package manager lockfiles; choose one before installation');
  const manager = locks[0] ?? pkg.packageManager?.split('@')[0] ?? 'npm';
  if (!['npm','pnpm','yarn','bun'].includes(manager)) throw new Error('Unsupported package manager');
  return { root, pkg, app: roots[0], manager };
}

async function routes(dir, segments = [], result = []) {
  for (const entry of await readdir(dir, {withFileTypes:true})) {
    if (entry.isSymbolicLink()) throw new Error('Symlinks in route trees require manual installation');
    if (entry.isDirectory()) {
      if (entry.name.startsWith('_')) continue;
      if (entry.name.startsWith('@') || entry.name.startsWith('(.' )) throw new Error('Parallel/intercepted routes require manual route review');
      await routes(path.join(dir,entry.name), /^\([^)]*\)$/.test(entry.name) ? segments : [...segments,entry.name], result);
    } else if (/^(page|route)\.(tsx?|jsx?|mjs)$/.test(entry.name)) result.push(segments);
  }
  return result;
}
function overlaps(route, mount) {
  for (let i=0; i<Math.min(route.length,mount.length); i++) {
    if (route[i].startsWith('[')) return true; // Conservative: dynamic routes can shadow a mount.
    if (route[i] !== mount[i]) return false;
  }
  return route.length >= mount.length;
}
async function safeTarget(root, relative) {
  const resolved = path.resolve(root, relative);
  if (!resolved.startsWith(`${root}${path.sep}`)) throw new Error('Generated path escaped project');
  let current = root;
  for (const part of path.relative(root,resolved).split(path.sep)) {
    current = path.join(current,part);
    if (await exists(current) && (await lstat(current)).isSymbolicLink()) throw new Error('Generated paths cannot contain symlinks');
  }
  return resolved;
}
export async function install(directory, options = {}) {
  const project = await inspectProject(directory);
  const {root,app,pkg} = project;
  const admin = options.admin ?? '/admin', api = options.api ?? '/api/cms';
  if (![admin,api].every(p => mountPattern.test(p))) throw new Error('Mounts require static absolute paths without trailing slash');
  if (admin === api || admin.startsWith(`${api}/`) || api.startsWith(`${admin}/`)) throw new Error('Admin and API mounts overlap');
  const manifestPath = await safeTarget(root,'.next-content-cms/installation.json');
  if (await exists(manifestPath)) {
    const manifest = JSON.parse(await readFile(manifestPath,'utf8'));
    if (manifest.admin !== admin || manifest.api !== api) throw new Error('Mount relocation requires manual migration; existing installation preserved');
    for (const [file,checksum] of Object.entries(manifest.files)) {
      const target = await safeTarget(root,file);
      if (!await exists(target) || hash(await readFile(target,'utf8')) !== checksum) throw new Error(`Generated file changed: ${file}; resolve manually`);
    }
    return {...project,files:[],status:'unchanged'};
  }
  for (const route of await routes(path.join(root,app))) {
    if ([admin,api].some(p => overlaps(route,p.slice(1).split('/')))) throw new Error(`Route collision near /${route.join('/')}; choose another mount or install manually`);
  }
  const adminDir = `${app}/(cms)${admin}`;
  const apiDir = `${app}/(cms)${api}/[[...segments]]`;
  const configImport = file => {
    let relative = path.relative(path.dirname(path.join(root,file)),path.join(root,'cms.config')).replaceAll('\\','/');
    return relative.startsWith('.') ? relative : `./${relative}`;
  };
  const page = `${adminDir}/[[...segments]]/page.tsx`, handler = `${apiDir}/route.ts`;
  const preferences = options.setup?.preferences;
  const credentials = options.setup?.credentials;
  if (preferences && (typeof preferences.pages !== 'boolean' || typeof preferences.pageBuilder !== 'boolean' || !['local','entra'].includes(preferences.auth) || (preferences.pageBuilder && !preferences.pages))) throw new Error('Invalid setup preferences');
  const privateEnvironment = credentials ? serializeCredentials(credentials) : undefined;
  if (credentials && (await readEnvironment(root, {})).files.length) throw new Error('Environment files appeared during setup; existing values preserved, run setup again');
  const collectionDirectory = app === 'src/app' ? 'src/cms/collections' : 'cms/collections';
  const files = {
    'cms.config.ts': `import 'server-only';\nimport { localStorage } from '@next-content-cms/storage-local';\nimport { defineConfig } from '@next-content-cms/core';\nimport { mongodbAdapter } from '@next-content-cms/db-mongodb';\n\nexport default defineConfig({\n  admin: {path: '${admin}'},\n  api: {prefix: '${api}'},\n  database: mongodbAdapter({uri: process.env.MONGODB_URI ?? '', databaseName: process.env.MONGODB_DATABASE ?? ''}),\n  media:{storage:localStorage({persistent:true})},\n  collections: [],\n});\n`,
    [`${adminDir}/layout.tsx`]: `import { AdminLayout } from '@next-content-cms/next/admin';\nimport '@next-content-cms/admin/styles.css';\nexport default AdminLayout;\n`,
    [page]: `import { createAdminPage } from '@next-content-cms/next/admin';\nimport config from '${configImport(page)}';\nexport default createAdminPage(config);\n`,
    [handler]: `import { createRESTHandlers } from '@next-content-cms/next/rest';\nimport config from '${configImport(handler)}';\nconst handlers = createRESTHandlers(config);\nexport const GET = handlers.GET;\nexport const HEAD = handlers.HEAD;\nexport const OPTIONS = handlers.OPTIONS;\nexport const POST = handlers.POST;\nexport const PUT = handlers.PUT;\nexport const PATCH = handlers.PATCH;\nexport const DELETE = handlers.DELETE;\n`,
  };
  if(preferences)files['cms.config.ts']=files['cms.config.ts'].replace('  collections: [],',`  auth: {local: {enabled: ${preferences.auth==='local'}}},\n  collections: [],`);
  if (preferences?.pages) {
    files[`${collectionDirectory}/Pages.ts`] = `import { defineCollection } from '@next-content-cms/core';\n\nexport const Pages = defineCollection({\n  slug: 'pages',\n  label: 'Pages',\n  drafts: true,\n  access: {read: () => true},\n  fields: [\n    {name: 'title', type: 'text', required: true},\n    {name: 'slug', type: 'text', required: true, unique: true},\n    {name: 'content', type: 'textarea'},\n  ],\n});\n`;
    files['cms.config.ts'] = files['cms.config.ts'].replace("import { defineConfig }", `import { Pages } from './${collectionDirectory}/Pages';\nimport { defineConfig }`).replace('collections: []', 'collections: [Pages]');
  }
  if(preferences?.pageBuilder){
    const generated=collectionDirectory.replace(/collections$/,'generated');
    files[`${generated}/client-map.ts`]=`import { BuilderField } from '@next-content-cms/page-builder/editor';\nexport const components = {pageBuilder: BuilderField};\n`;
    files[`${collectionDirectory}/Pages.ts`]=files[`${collectionDirectory}/Pages.ts`].replace("import { defineCollection }", "import { builderField } from '@next-content-cms/page-builder';\nimport { defineCollection }").replace("    {name: 'slug', type: 'text', required: true, unique: true},\n    {name: 'content', type: 'textarea'},", "    builderField(),").replace("{name: 'title', type: 'text', required: true}","{name: 'title', type: 'text', required: true, unique: true}").replace('  drafts: true,',"  drafts: true,\n  visibilityField: 'layout',");
    let componentImport=path.relative(path.dirname(page),`${generated}/client-map`).replaceAll('\\','/');if(!componentImport.startsWith('.'))componentImport=`./${componentImport}`;
    files[`${adminDir}/layout.tsx`]=files[`${adminDir}/layout.tsx`].replace("import '@next-content-cms/admin/styles.css';", "import '@next-content-cms/admin/styles.css';\nimport '@next-content-cms/page-builder/styles.css';");
    files[page]=files[page].replace("import config",`import { components } from '${componentImport}';\nimport config`).replace('createAdminPage(config)','createAdminPage(config, {}, components)');
  }
  if(preferences&&preferences.auth!=='local'){
    files['cms.config.ts']=files['cms.config.ts'].replace('auth: {local:',`auth: {microsoftEntra: {enabled: true, tenantId: process.env.ENTRA_TENANT_ID ?? '', clientId: process.env.ENTRA_CLIENT_ID ?? '', clientSecret: process.env.ENTRA_CLIENT_SECRET ?? '', baseURL: process.env.CMS_PUBLIC_URL ?? ''}, local:`);
  }
  if (preferences) files['.next-content-cms/setup.json'] = `${JSON.stringify({version:1,pages:preferences.pages,pageBuilder:{requested:preferences.pageBuilder,status:preferences.pageBuilder?'ready':'disabled'},auth:{provider:preferences.auth,status:preferences.auth==='local'?'local-ready':'environment-required'}},null,2)}\n`;
  if (!await exists(path.join(root,'.env.example'))) files['.env.example'] = 'MONGODB_URI=\nMONGODB_DATABASE=\nENTRA_TENANT_ID=\nENTRA_CLIENT_ID=\nENTRA_CLIENT_SECRET=\nCMS_PUBLIC_URL=\n';
  for (const file of Object.keys(files)) if (await exists(await safeTarget(root,file))) throw new Error(`Refusing to overwrite ${file}`);
  const dependencies = {...pkg.dependencies};
  for (const name of packages) dependencies[`@next-content-cms/${name}`] ??= releaseVersion;
  if(preferences?.pageBuilder)dependencies['@next-content-cms/page-builder']??=releaseVersion;
  dependencies['server-only'] ??= '^0.0.1';
  const packageText = await readFile(path.join(root,'package.json'),'utf8');
  const nextPackage = `${JSON.stringify({...pkg,dependencies},null,2)}\n`;
  const manifest = {version:1,admin,api,files:Object.fromEntries(Object.entries(files).map(([name,content]) => [name,hash(content)]))};
  files['.next-content-cms/installation.json'] = `${JSON.stringify(manifest,null,2)}\n`;
  const ignorePath = await safeTarget(root,'.gitignore');
  const originalIgnore = await exists(ignorePath) ? await readFile(ignorePath,'utf8') : undefined;
  const nextIgnore = credentials ? `${originalIgnore ?? ''}${originalIgnore?.endsWith('\n') || !originalIgnore ? '' : '\n'}\n# CMS local credentials\n/.env.local\n` : undefined;
  const changes = {...files};
  if (credentials) { changes['.env.local'] = '[redacted: MongoDB credentials]'; changes['.gitignore'] = nextIgnore; }
  const plan = { ...project, files:Object.keys(changes), changes, status:options.apply ? 'installed' : 'preview', dependencies, warnings:['Review inherited host layouts and routing.',...(preferences&&preferences.auth!=='local'?['Set ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET and CMS_PUBLIC_URL; provision identity mappings.']:[]),...(credentials ? [] : ['Set MONGODB_URI and MONGODB_DATABASE in an ignored local environment file.'])] };
  if (!options.apply) return plan;
  const created = [];
  try {
    for (const [name,content] of Object.entries(files)) {
      const target = await safeTarget(root,name);
      await mkdir(path.dirname(target),{recursive:true});
      await writeFile(target,content,{flag:'wx'}); created.push(target);
    }
    if (credentials) {
      await writeFile(ignorePath,nextIgnore);
      const target = await safeTarget(root,'.env.local');
      await writeFile(target,privateEnvironment,{flag:'wx',mode:0o600}); created.push(target);
    }
    await writeFile(path.join(root,'package.json'),nextPackage);
  } catch (e) {
    for (const file of created.reverse()) await unlink(file);
    if (credentials) {
      if (originalIgnore === undefined) await unlink(ignorePath).catch(error => { if (error.code !== 'ENOENT') throw error; });
      else await writeFile(ignorePath,originalIgnore);
    }
    await writeFile(path.join(root,'package.json'),packageText);
    throw e;
  }
  return plan;
}
export async function doctor(directory) {
  const project = await inspectProject(directory);
  const file = await safeTarget(project.root,'.next-content-cms/installation.json');
  if (!await exists(file)) throw new Error('No installation manifest; use init preview or follow manual installation guidance');
  const manifest = JSON.parse(await readFile(file,'utf8'));
  const issues = [];
  for (const name of [...packages.map(name => `@next-content-cms/${name}`),'server-only']) {
    if (!project.pkg.dependencies?.[name]) issues.push(`Missing runtime dependency: ${name}`);
  }
  for (const [name,checksum] of Object.entries(manifest.files)) {
    const target = await safeTarget(project.root,name);
    if (!await exists(target) || hash(await readFile(target,'utf8')) !== checksum) issues.push(`Review modified/missing file: ${name}`);
  }
  const environment = await readEnvironment(project.root);
  for (const key of ['MONGODB_URI','MONGODB_DATABASE']) if (!environment.values[key]) issues.push(`${key} is missing from environment files and command environment`);
  return {status:issues.length ? 'attention' : 'ok',issues,manager:project.manager,scope:'Static installation checks; run next build to validate custom config and mounts'};
}
