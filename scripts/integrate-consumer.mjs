import {readFile,writeFile,mkdir,copyFile,lstat,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const repository=fileURLToPath(new URL('../',import.meta.url));
const project=path.resolve(process.argv[2]??path.join(repository,'../test-cms'));
if(path.basename(project)!=='test-cms'||project===path.resolve(repository))throw Error('Expected the explicitly authorized test-cms project');
const digest=value=>createHash('sha256').update(value).digest('hex');
const manifestPath=path.join(project,'.next-content-cms/installation.json');
const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
const configPath='cms.config.ts';
const pagesPath='src/cms/collections/Pages.ts';
for(const relative of [configPath,pagesPath]){
 const text=await readFile(path.join(project,relative),'utf8');
 if(!manifest.files[relative]||digest(text)!==manifest.files[relative])throw Error(`Consumer customization found: ${relative}. Preserve and migrate manually.`);
}
const configOriginal=await readFile(path.join(project,configPath),'utf8');
if(configOriginal.includes('auth:'))throw Error('Consumer auth is already configured; inspect before applying this initial migration');
if(!configOriginal.includes('  collections: [Pages],'))throw Error('Unexpected consumer config; inspect manually');
const backup=path.join(project,'.next-content-cms/backups',new Date().toISOString().replace(/[:.]/g,'-'));
await mkdir(backup,{recursive:true});
const originalPackage=JSON.parse(await readFile(path.join(project,'package.json'),'utf8'));
for(const relative of ['package.json','package-lock.json',configPath,pagesPath,'.next-content-cms/installation.json','.next-content-cms/setup.json','.gitignore']){
 try{const data=await readFile(path.join(project,relative));const target=path.join(backup,relative);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,data);}catch(error){if(error.code!=='ENOENT')throw error;}
}
// Credentials are deliberately neither copied nor printed.
const names=['core','admin','db-mongodb','next','cli'];
for(const name of names){
 const {version}=JSON.parse(await readFile(path.join(repository,'packages',name,'package.json'),'utf8'));
 const filename=`next-content-cms-${name}-${version}.tgz`;const source=path.join(repository,'.artifacts',filename);const target=path.join(project,'vendor/next-content-cms',filename);
 await mkdir(path.dirname(target),{recursive:true});
 try{await lstat(target);if(digest(await readFile(target))!==digest(await readFile(source)))throw Error(`Artifact content changed without a version bump: ${filename}`);}catch(error){if(error.code!=='ENOENT')throw error;await copyFile(source,target);}
 originalPackage.dependencies[`@next-content-cms/${name}`]=`file:vendor/next-content-cms/${filename}`;
}
originalPackage.overrides={...originalPackage.overrides,...Object.fromEntries(['core','admin','db-mongodb'].map(name=>[`@next-content-cms/${name}`,`$@next-content-cms/${name}`]))};
await writeFile(path.join(project,'package.json'),JSON.stringify(originalPackage,null,2)+'\n');
const newConfig=configOriginal.replace('  collections: [Pages],','  auth: {local: {enabled: true}},\n  collections: [Pages],');
const newPages=await readFile(path.join(repository,'apps/playground/cms/collections/Pages.ts'),'utf8');
await writeFile(path.join(project,configPath),newConfig);await writeFile(path.join(project,pagesPath),newPages);
manifest.files[configPath]=digest(newConfig);manifest.files[pagesPath]=digest(newPages);
const setupPath=path.join(project,'.next-content-cms/setup.json');const setup=JSON.parse(await readFile(setupPath,'utf8'));setup.auth.status='local-ready';
const setupContent=JSON.stringify(setup,null,2)+'\n';await writeFile(setupPath,setupContent);if(manifest.files['.next-content-cms/setup.json'])manifest.files['.next-content-cms/setup.json']=digest(setupContent);
manifest.release='0.2.0';await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');
const ignorePath=path.join(project,'.gitignore');const ignore=await readFile(ignorePath,'utf8');if(!ignore.includes('.next-content-cms/backups/'))await writeFile(ignorePath,`${ignore}\n.next-content-cms/backups/\n`);
let npm;
for(const parent of [path.dirname(process.execPath),path.resolve(path.dirname(process.execPath),'..')]){const candidate=path.join(parent,'node_modules/npm/bin/npm-cli.js');try{await access(candidate);npm??=candidate;}catch{}}
if(!npm)throw Error('npm entry not found; run npm install in test-cms');
await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[npm,'install','--ignore-scripts','--no-audit','--no-fund','--prefer-offline'],{cwd:project,stdio:'inherit'});child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error('Consumer dependency installation failed; backups are available')));});
await writeFile(path.join(repository,'.artifacts/consumer-integration.json'),JSON.stringify({project,backup,status:'packages-installed',release:'0.2.0',environment:'preserved'},null,2));
console.log(`Integrated ${project}`);console.log(`Backup: ${backup}`);
