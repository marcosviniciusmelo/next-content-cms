import {readFile,writeFile,mkdir,copyFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const repository=process.cwd(),project=path.resolve(repository,'../test-cms');
if(JSON.parse(await readFile(path.join(repository,'package.json'),'utf8')).name!=='next-content-cms'||path.basename(project)!=='test-cms')throw Error('Unexpected delivery project');
const names=['core','admin','db-mongodb','next','cli','storage-local','page-builder'];
const version=JSON.parse(await readFile('packages/core/package.json','utf8')).version;
const backup=path.join(project,'.next-content-cms/backups',new Date().toISOString().replace(/[:.]/g,'-')+'-'+version);
await mkdir(backup,{recursive:true});
for(const file of ['package.json','package-lock.json','cms.config.ts','README.md','.next-content-cms/installation.json']){try{const target=path.join(backup,file);await mkdir(path.dirname(target),{recursive:true});await copyFile(path.join(project,file),target);}catch(e){if(e.code!=='ENOENT')throw e;}}
const pkg=JSON.parse(await readFile(path.join(project,'package.json'),'utf8'));
for(const name of names){const manifest=JSON.parse(await readFile(`packages/${name}/package.json`,'utf8'));if(manifest.version!==version)throw Error('Incoherent package versions');const filename=`next-content-cms-${name}-${version}.tgz`;const source=path.join(repository,'.artifacts',filename),target=path.join(project,'vendor/next-content-cms',filename);await mkdir(path.dirname(target),{recursive:true});try{await access(target);if(createHash('sha256').update(await readFile(source)).digest('hex')!==createHash('sha256').update(await readFile(target)).digest('hex'))throw Error('Immutable archive mismatch');}catch(e){if(e.code!=='ENOENT')throw e;await copyFile(source,target);}pkg.dependencies[`@next-content-cms/${name}`]=`file:vendor/next-content-cms/${filename}`;}
const collection=`import { defineCollection } from '@next-content-cms/core';

// Local users: assign TEST01 / TEST02 through Users > CMS groups, then sign in again.
export const TenantNotes = defineCollection({
  slug: 'tenant-notes',
  label: 'Tenant notes',
  admin: { group: 'Multi-tenant' },
  drafts: true,
  tenant: { documentField: 'tenantId', identityField: 'groups', bypassAdmin: true },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'tenantId', label: 'Tenant', type: 'select', options: ['TEST01', 'TEST02'], required: true },
    { name: 'content', type: 'textarea' },
  ],
});
`;
const collectionPath=path.join(project,'src/cms/collections/TenantNotes.ts');
try{const current=await readFile(collectionPath,'utf8');if(current!==collection)throw Error('Preserve existing customized TenantNotes');}catch(e){if(e.code!=='ENOENT')throw e;await writeFile(collectionPath,collection);}
let config=await readFile(path.join(project,'cms.config.ts'),'utf8');
if(!config.includes('./src/cms/collections/TenantNotes')){if(!config.includes('collections: [Pages, Posts, Categories, Test]'))throw Error('Unexpected consumer collection registration');config=config.replace('import "server-only";','import "server-only";\nimport { TenantNotes } from "./src/cms/collections/TenantNotes";').replace('collections: [Pages, Posts, Categories, Test]','collections: [Pages, Posts, Categories, Test, TenantNotes]');await writeFile(path.join(project,'cms.config.ts'),config);}
await writeFile(path.join(project,'package.json'),JSON.stringify(pkg,null,2)+'\n');
const readmePath=path.join(project,'README.md');let readme=await readFile(readmePath,'utf8');if(!readme.includes('## Multi-tenant acceptance')){readme+='\n## Multi-tenant acceptance\n\nThe Tenant notes collection demonstrates server-side tenant isolation. Administrators deliberately bypass the scope to manage all records. In Users, create two editors and assign CMS groups TEST01 and TEST02 respectively. Sign in as each editor in separate browser sessions; create notes with the matching Tenant value. Each editor can list, open, edit, publish and delete only notes for their group. Selecting the other tenant is rejected by the server. Users without matching groups cannot access this collection. Viewers may read only published notes within their tenant. Multiple groups grant access to their union. Existing Pages, Posts, Categories and Test data are unchanged. This is record scoping, not separate databases or a tenant provisioning/switching UI.\n';await writeFile(readmePath,readme);}
await writeFile('.artifacts/consumer-integration.json',JSON.stringify({project,backup,release:version,status:'ready-for-install',environment:'preserved',addedCollection:'tenant-notes'},null,2)+'\n');
console.log(`Prepared ${version} in ${project}; backup ${backup}`);
