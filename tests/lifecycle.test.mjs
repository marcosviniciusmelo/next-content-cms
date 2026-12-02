import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {install,doctor} from '../packages/cli/src/installer.mjs';import {upgrade} from '../packages/cli/src/upgrade.mjs';import {scaffold} from '../packages/cli/src/scaffold.mjs';
test('upgrade previews without writes, backs up owned files and preserves customizations and secrets',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'ncc-lifecycle-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(path.join(root,'src/app'),{recursive:true});await writeFile(path.join(root,'package.json'),JSON.stringify({dependencies:{next:'16.4.6',react:'19.3.1','react-dom':'19.3.1'}}));await writeFile(path.join(root,'tsconfig.json'),'{}');
 const secret='MONGODB_URI=mongodb://private-canary\nMONGODB_DATABASE=private\n';await writeFile(path.join(root,'.env.local'),secret);
 await install(root,{apply:true,setup:{preferences:{pages:true,pageBuilder:true,auth:'local'}}});
 const pkg=await readFile(path.join(root,'package.json'),'utf8');const preview=await upgrade(root);assert.equal(preview.status,'preview');assert.equal(await readFile(path.join(root,'package.json'),'utf8'),pkg);assert.ok(!JSON.stringify(preview).includes('private-canary'));
 const applied=await upgrade(root,{apply:true});assert.equal(applied.status,'upgraded');assert.equal(await readFile(path.join(root,'.env.local'),'utf8'),secret);assert.ok(applied.backup.startsWith(root));assert.equal((await doctor(root)).status,'ok');
 const original=await readFile(path.join(root,'src/cms/collections/Pages.ts'),'utf8');await writeFile(path.join(root,'src/cms/collections/Pages.ts'),original+'// customized\n');await assert.rejects(upgrade(root,{apply:true}),/Customized file/);assert.equal(await readFile(path.join(root,'src/cms/collections/Pages.ts'),'utf8'),original+'// customized\n');
 assert.match(await scaffold(root,'create:collection','articles',false),/Preview/);await scaffold(root,'create:collection','articles',true);await assert.rejects(scaffold(root,'create:collection','articles',true),e=>e.code==='EEXIST');await scaffold(root,'create:plugin','sample-plugin',true);await assert.rejects(scaffold(root,'create:plugin','../bad',true));
});
