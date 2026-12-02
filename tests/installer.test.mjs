import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,mkdir,rm,readdir} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';
import {install,doctor} from '../packages/cli/src/installer.mjs';
async function fixture(t,src=false){const root=await mkdtemp(path.join(os.tmpdir(),'ncc-install-'));t.after(()=>rm(root,{recursive:true,force:true}));await mkdir(path.join(root,src?'src/app':'app'),{recursive:true});await writeFile(path.join(root,'package.json'),JSON.stringify({dependencies:{next:'16.4.6',react:'19.3.1','react-dom':'19.3.1'}}));await writeFile(path.join(root,'tsconfig.json'),'{}');return root;}
for(const src of [false,true])test(`installer preview, apply, repeat and edited-file protection (${src?'src/app':'app'})`,async t=>{
 const root=await fixture(t,src);const before=await readdir(root);const preview=await install(root);assert.equal(preview.status,'preview');assert.deepEqual(await readdir(root),before);
 const applied=await install(root,{apply:true});assert.equal(applied.files.filter(f=>f.includes('(cms)')).length,3);assert.equal((await install(root)).status,'unchanged');
 for(const file of applied.files.filter(f=>f.includes('(cms)'))){const source=await readFile(path.join(root,file),'utf8');assert.doesNotMatch(source,/export\s+const\s+(runtime|dynamic|revalidate|fetchCache|dynamicParams)\s*=/,'generated routes must support Cache Components');}
 const page=applied.files.find(f=>f.endsWith('page.tsx'));await writeFile(path.join(root,page),'user edit');await assert.rejects(install(root,{apply:true}),/changed/);assert.equal(await readFile(path.join(root,page),'utf8'),'user edit');assert.equal((await doctor(root)).status,'attention');
});
test('conflicting routes and invalid prefixes never change consumer files',async t=>{
 const root=await fixture(t);await mkdir(path.join(root,'app/(site)/admin'),{recursive:true});await writeFile(path.join(root,'app/(site)/admin/page.tsx'),'host');await assert.rejects(install(root,{apply:true}),/collision/);await assert.rejects(install(root,{admin:'/../escape'}),/static/);
});
test('dynamic host routes are conservatively rejected',async t=>{const root=await fixture(t);await mkdir(path.join(root,'app/[[...slug]]'),{recursive:true});await writeFile(path.join(root,'app/[[...slug]]/page.tsx'),'host');await assert.rejects(install(root),/collision/);});
test('unsupported static deployment and framework versions are rejected',async t=>{
 const root=await fixture(t);await writeFile(path.join(root,'next.config.ts'),"export default {output: 'export'}");await assert.rejects(install(root),/Static export/);
 await rm(path.join(root,'next.config.ts'));await writeFile(path.join(root,'package.json'),JSON.stringify({dependencies:{next:'15.0.0',react:'19.3.1','react-dom':'19.3.1'}}));await assert.rejects(install(root),/compatible next/);
});
test('invalid manifest location preserves host files and package.json',async t=>{
 const root=await fixture(t);const pkg=await readFile(path.join(root,'package.json'),'utf8');await writeFile(path.join(root,'.next-content-cms'),'host-file');await assert.rejects(install(root,{apply:true}));
 assert.equal(await readFile(path.join(root,'package.json'),'utf8'),pkg);await assert.rejects(readFile(path.join(root,'cms.config.ts')));assert.equal(await readFile(path.join(root,'.next-content-cms'),'utf8'),'host-file');
});
test('doctor reports missing runtime dependencies without touching files',async t=>{
 const root=await fixture(t);await install(root,{apply:true});const file=path.join(root,'package.json');const pkg=JSON.parse(await readFile(file,'utf8'));delete pkg.dependencies['@next-content-cms/core'];const content=JSON.stringify(pkg);await writeFile(file,content);const result=await doctor(root);assert.ok(result.issues.includes('Missing runtime dependency: @next-content-cms/core'));assert.equal(await readFile(file,'utf8'),content);
});
