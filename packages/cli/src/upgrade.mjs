import {readFile,writeFile,mkdir,mkdtemp,rm,lstat,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';import path from 'node:path';import os from 'node:os';
import {install,inspectProject} from './installer.mjs';
const checksum=value=>createHash('sha256').update(value).digest('hex');
async function safe(root,relative){if(path.isAbsolute(relative)||relative.split(/[\\/]/).includes('..'))throw Error('Unsafe upgrade path');let current=root;for(const part of relative.split(/[\\/]/)){current=path.join(current,part);try{if((await lstat(current)).isSymbolicLink())throw Error('Upgrade refuses links');}catch(error){if(error.code!=='ENOENT')throw error;}}return current;}
export async function upgrade(directory,{apply=false,artifacts}={}){
 const project=await inspectProject(directory),root=project.root;
 const version=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
 const manifest=JSON.parse(await readFile(path.join(root,'.next-content-cms/installation.json'),'utf8'));
 const setup=JSON.parse(await readFile(path.join(root,'.next-content-cms/setup.json'),'utf8'));
 for(const [relative,hash] of Object.entries(manifest.files)){
  if(path.isAbsolute(relative)||relative.split(/[\\/]/).includes('..'))throw Error('Unsafe manifest path');
  let current=root;for(const part of relative.split(/[\\/]/)){current=path.join(current,part);if((await lstat(current)).isSymbolicLink())throw Error('Upgrade refuses links');}
  if(checksum(await readFile(current))!==hash)throw Error(`Customized file: ${relative}. Preserve and migrate manually.`);
 }
 const staging=await mkdtemp(path.join(os.tmpdir(),'ncc-upgrade-'));
 try{
  await mkdir(path.join(staging,project.app),{recursive:true});await writeFile(path.join(staging,'package.json'),JSON.stringify(project.pkg));await writeFile(path.join(staging,'tsconfig.json'),'{}');
  // Presence suppresses MongoDB prompts; no credentials or consumer env are copied.
  await writeFile(path.join(staging,'.env'),'');
  const preferences={pages:setup.pages,pageBuilder:setup.pageBuilder.requested,auth:setup.auth.provider};
  const desired=await install(staging,{admin:manifest.admin,api:manifest.api,setup:{preferences},apply:true});
  const nextManifest=JSON.parse(await readFile(path.join(staging,'.next-content-cms/installation.json'),'utf8'));
  const changes={};
  for(const relative of Object.keys(nextManifest.files)){
   await safe(root,relative);
   const next=await readFile(path.join(staging,relative),'utf8');let existing;
   try{if((await lstat(path.join(root,relative))).isSymbolicLink())throw Error('Upgrade refuses links');existing=await readFile(path.join(root,relative),'utf8');}catch(error){if(error.code!=='ENOENT')throw error;}
   if(existing!==undefined&&!Object.hasOwn(manifest.files,relative)){if(relative==='.env.example'){delete nextManifest.files[relative];continue;}throw Error(`Unowned file exists: ${relative}`);}
   if(existing!==next)changes[relative]=next;
  }
  const pkg=structuredClone(project.pkg);const packageNames=['core','admin','next','db-mongodb','storage-local','cli',...(preferences.pageBuilder?['page-builder']:[])];
  const archives=[];
  for(const name of packageNames){
   if(artifacts){const filename=`next-content-cms-${name}-${version}.tgz`,source=path.resolve(artifacts,filename),bytes=await readFile(source),target=path.join(root,'vendor/next-content-cms',filename);try{if(checksum(await readFile(target))!==checksum(bytes))throw Error(`Immutable artifact collision: ${filename}`);}catch(error){if(error.code!=='ENOENT')throw error;}archives.push({source,target});pkg.dependencies[`@next-content-cms/${name}`]=`file:vendor/next-content-cms/${filename}`;}
   else pkg.dependencies[`@next-content-cms/${name}`]=version;
  }
  if(artifacts){pkg.overrides??={};for(const name of packageNames)pkg.overrides[`@next-content-cms/${name}`]=`$@next-content-cms/${name}`;}
  changes['package.json']=JSON.stringify(pkg,null,2)+'\n';changes['.next-content-cms/installation.json']=JSON.stringify(nextManifest,null,2)+'\n';
  const plan={version,status:apply?'upgraded':'preview',files:Object.keys(changes),dependencies:packageNames.map(name=>`@next-content-cms/${name}`),next:'Install dependencies, back up the database, stop writes and run next-content-cms db:migrate --apply.'};
  for(const archive of archives)await safe(root,path.relative(root,archive.target));
  if(!apply)return plan;
  const backup=await safe(root,path.join('.next-content-cms/backups',new Date().toISOString().replaceAll(':','-')));await mkdir(backup,{recursive:true});
  const originals=new Map();
  for(const relative of Object.keys(changes)){const target=path.join(root,relative);try{const bytes=await readFile(target);originals.set(relative,bytes);const destination=path.join(backup,relative);await mkdir(path.dirname(destination),{recursive:true});await writeFile(destination,bytes,{flag:'wx'});}catch(error){if(error.code!=='ENOENT')throw error;}}
  for(const filename of ['package-lock.json','pnpm-lock.yaml'])try{await copyFile(path.join(root,filename),path.join(backup,filename));}catch(error){if(error.code!=='ENOENT')throw error;}
  try{for(const archive of archives){await mkdir(path.dirname(archive.target),{recursive:true});await copyFile(archive.source,archive.target);}for(const [relative,content] of Object.entries(changes)){const target=path.join(root,relative);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,content);}}
  catch(error){for(const relative of Object.keys(changes)){if(originals.has(relative))await writeFile(path.join(root,relative),originals.get(relative));else await rm(path.join(root,relative),{force:true});}throw error;}
  return {...plan,backup};
 }finally{await rm(staging,{recursive:true,force:true});}
}
