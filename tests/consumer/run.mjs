import {mkdtemp,mkdir,readFile,writeFile,readdir,access,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {install,doctor} from '../../packages/cli/src/installer.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const output=path.join(root,'.artifacts');await mkdir(output,{recursive:true});
await rm(path.join(output,'consumer-results.json'),{force:true});
const temp=await mkdtemp(path.join(os.tmpdir(),'ncc-consumer-'));
console.log('Consumer fixtures:',temp);
const canary='phase1-client-exclusion-canary';
const env={...process.env,COREPACK_ENABLE_DOWNLOAD_PROMPT:'0',NEXT_TELEMETRY_DISABLED:'1',TURBO_TELEMETRY_DISABLED:'1',MONGODB_URI:`mongodb://${canary}:unused@127.0.0.1:1`,MONGODB_DATABASE:'consumer_build'};
async function run(command,args,cwd){
 if(process.platform==='win32'&&command.endsWith('.cmd')){
  const scripts=command==='npm.cmd'?['npm/bin/npm-cli.js']:['pnpm/bin/pnpm.mjs','pnpm/bin/pnpm.cjs','corepack/dist/pnpm.js'];
  let script;
  const parents=[path.dirname(process.execPath),path.resolve(path.dirname(process.execPath),'..'),...(process.env.PATH??'').split(path.delimiter).filter(Boolean)];
  for(const parent of parents)for(const file of scripts){const candidate=path.join(parent,'node_modules',file);try{await access(candidate);script??=candidate;}catch{}}
  if(!script)throw Error(`Cannot locate ${command} Node entry; install alongside Node to run consumer checks`);
  args=[script,...args];command=process.execPath;
 }
 return new Promise((resolve,reject)=>{
 const child=spawn(command,args,{cwd,env,stdio:'inherit'});
 child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error(`${command} exited ${code}`)));
});}
const pnpm=process.platform==='win32'?'pnpm.cmd':'pnpm';
const npm=process.platform==='win32'?'npm.cmd':'npm';
const names=['core','admin','db-mongodb','next','cli','storage-local','page-builder'];
for(const name of names)await run(pnpm,['pack','--pack-destination',output],path.join(root,'packages',name));
const dependencies={};
for(const name of names){const {version}=JSON.parse(await readFile(path.join(root,'packages',name,'package.json'),'utf8'));dependencies[`@next-content-cms/${name}`]=`file:${path.join(output,`next-content-cms-${name}-${version}.tgz`).replaceAll('\\','/')}`;}
const overrides=Object.fromEntries(['core','admin','db-mongodb'].map(name=>[`@next-content-cms/${name}`,`$@next-content-cms/${name}`]));
async function files(dir){const result=[];for(const entry of await readdir(dir,{withFileTypes:true})){if(entry.isDirectory())result.push(...await files(path.join(dir,entry.name)));else result.push(path.join(dir,entry.name));}return result;}
async function port(){const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
for(const src of [false,true]){
 const dir=path.join(temp,src?'src-app':'root-app');await mkdir(dir,{recursive:true});
 const app=src?'src/app':'app';const admin=src?'/dashboard':'/admin';const api=src?'/backend/content':'/api/cms';const base=src?'/portal':'';
 await writeFile(path.join(dir,'package.json'),JSON.stringify({name:'consumer',private:true,type:'module',dependencies:{...dependencies,next:'16.4.6',react:'19.3.1','react-dom':'19.3.1','server-only':'0.0.1',typescript:'5.9.3','@types/react':'^19.0.0','@types/node':'^24.0.0'},overrides},null,2));
 await writeFile(path.join(dir,'tsconfig.json'),await readFile(path.join(root,'apps/playground/tsconfig.json')));
 await writeFile(path.join(dir,'next.config.ts'),`export default {basePath:${JSON.stringify(base)},cacheComponents:${src},partialPrefetching:${src}};\n`);
 const host={
  [`${app}/layout.tsx`]:`import type {ReactNode} from 'react';export default function Layout({children}:{children:ReactNode}){return <html><body><header>Host chrome</header>{children}</body></html>}`,
  [`${app}/(site)/page.tsx`]:`export default function Home(){return <h1>Host home</h1>}`,
  [`${app}/account/page.tsx`]:`export default function Account(){return <h1>Host account</h1>}`,
  [`${app}/api/checkout/route.ts`]:`export function GET(){return Response.json({host:true})}`,
 };
 for(const [file,text] of Object.entries(host)){await mkdir(path.dirname(path.join(dir,file)),{recursive:true});await writeFile(path.join(dir,file),text);}
 const preview=await install(dir,{admin,api});assert.equal(preview.status,'preview');
 await install(dir,{admin,api,apply:true});assert.equal((await install(dir,{admin,api,apply:true})).status,'unchanged');
 assert.equal((await files(path.join(dir,app,'(cms)'))).length,3);
 for(const [file,text] of Object.entries(host))assert.equal(await readFile(path.join(dir,file),'utf8'),text);
 await run(npm,['install','--ignore-scripts','--no-audit','--no-fund','--prefer-offline'],dir);
 const cli=path.join(dir,'node_modules/@next-content-cms/cli/src/index.mjs');
 await run(process.execPath,[cli,'help'],dir);
 await run(process.execPath,[cli,'init','--admin',admin,'--api',api],dir);
 await run(process.execPath,[cli,'doctor'],dir);
 await run(process.execPath,['--input-type=module','-e',"try { await import('@next-content-cms/next/server'); process.exit(1); } catch(e) { if (!e.message.includes('Server Component')) throw e; }"],dir);
 // Consumer-owned extension: two registry entries and a nested public view, no new route files.
 const config=path.join(dir,'cms.config.ts');await writeFile(config,(await readFile(config,'utf8')).replace('collections: []',"collections: [{slug:'posts'}, {slug:'pages'}]"));
 const page=path.join(dir,app,`(cms)${admin}`,'[[...segments]]/page.tsx');await writeFile(page,(await readFile(page,'utf8')).replace('createAdminPage(config)',"createAdminPage(config, {'status/details': {public: true, render: () => <h1>Custom public view</h1>}})"));
 const next=path.join(dir,'node_modules/next/dist/bin/next');
 await run(process.execPath,[next,'build',...(process.env.CMS_TEST_WEBPACK==='1'?['--webpack']:[])],dir);
 const number=await port();const server=spawn(process.execPath,[next,'start','--hostname','127.0.0.1','--port',String(number)],{cwd:dir,env,stdio:'inherit'});
 try{
  const origin=`http://127.0.0.1:${number}${base}`;
  let ready=false;for(let i=0;i<100;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,200));}assert.ok(ready,'production server starts');
  for(const [url,phrase] of [['/','Host home'],['/account','Host account'],[admin,'Your CMS foundation is connected.'],[admin+'/status/details','Custom public view']]){const response=await fetch(origin+url);assert.equal(response.status,200,url);const text=await response.text();assert.ok(text.includes(phrase));assert.ok(text.includes('Host chrome'));}
  assert.deepEqual(await (await fetch(origin+'/api/checkout')).json(),{host:true});
  assert.equal((await fetch(origin+api)).status,200);
  const health=await fetch(origin+api+'/_system/health');assert.deepEqual(await health.json(),{status:'ok'});assert.equal(health.headers.get('cache-control'),'no-store');assert.ok(health.headers.get('x-request-id'));
  assert.equal((await fetch(origin+api+'/_system/health',{method:'POST'})).status,405);
  assert.equal((await fetch(origin+api+'/_system/health',{method:'OPTIONS'})).status,204);
  assert.equal((await fetch(origin+api+'/_system/health',{method:'HEAD'})).status,200);
  const missingAdmin=await fetch(origin+admin+'/missing');
  // A streamed Suspense response may have committed HTTP 200 before notFound().
  assert.ok([200,404].includes(missingAdmin.status));
  assert.match(await missingAdmin.text(),/noindex/,'missing admin page is not indexable');
  assert.equal((await fetch(origin+api+'/_system/missing')).status,404);
  assert.equal((await fetch(origin+api+'/posts')).status,403,'registered collections deny anonymous access by default');
  const publicHTML=await (await fetch(origin+'/')).text();
  assert.ok(!publicHTML.includes('ncc-admin'));
  const cssLinks=[...publicHTML.matchAll(/href="([^"]+\.css[^\"]*)"/g)].map(m=>m[1]);
  for(const href of cssLinks)assert.ok(!(await (await fetch(new URL(href,origin))).text()).includes('.ncc-admin'),'admin CSS absent from public route');
  const jsLinks=[...publicHTML.matchAll(/src="([^"]+\.js[^\"]*)"/g)].map(m=>m[1]);
  for(const href of jsLinks){const source=await (await fetch(new URL(href,origin))).text();for(const marker of ['Your CMS foundation is connected.','MongoClient','MONGODB_URI',canary])assert.ok(!source.includes(marker),`public JS excludes ${marker}`);}
  const staticFiles=await files(path.join(dir,'.next/static'));
  for(const file of staticFiles.filter(f=>f.endsWith('.js'))){const text=await readFile(file,'utf8');/* Admin documentation legitimately shows environment variable names. Actual URI values and the synthetic secret must stay server-only; public chunks also exclude variable names above. */assert.ok(!text.includes('mongodb://'));assert.ok(!text.includes(canary));}
  console.log(`PASS ${src?'src/app + basePath + custom mounts':'root app'}: packed build, host routes, nested views, health, errors, client boundaries, 3 entries`);
 }finally{server.kill();await new Promise(r=>{if(server.exitCode!==null)return r();server.once('exit',r);});}
}
await writeFile(path.join(output,'consumer-results.json'),JSON.stringify({status:'passed',node:process.version,next:'16.4.6',bundler:process.env.CMS_TEST_WEBPACK==='1'?'webpack':'turbopack',fixtures:temp,checks:['root-app','src-app','cache-components-off','cache-components-on','partial-prefetching','basePath','custom-mounts','packed-install','host-routes','health','methods','api-404','admin-not-found','public-bundles','client-secrets','three-files']},null,2));
