import path from 'node:path';
import {mkdir,readFile,writeFile,unlink,lstat,realpath} from 'node:fs/promises';
import type {StorageAdapter} from '@next-content-cms/core/types';
export function localStorage(options:{directory?:string;persistent?:boolean}={}):StorageAdapter {
 if(options.directory!==undefined&&!path.isAbsolute(options.directory))throw Error('Storage directory must be absolute');
 if(process.env.NODE_ENV==='production'&&!options.persistent)throw Error('Production storage requires a persistent volume');
 // Uploaded files belong to the runtime volume, never the deployment artifact.
 const root=path.resolve(/* turbopackIgnore: true */ options.directory??path.join(process.cwd(),'uploads'));
 const target=async(key:string)=>{
  if(!/^[a-f0-9-]{36}(?:-[a-z0-9-]{1,64})?\.(png|jpg|gif|webp|pdf|epub|mp4|webm)$/.test(key))throw Error('Invalid storage key');
  await mkdir(root,{recursive:true});if(await realpath(/* turbopackIgnore: true */ root)!==root)throw Error('Storage directory cannot be a link');
  const file=path.join(/* turbopackIgnore: true */ root,key);try{if((await lstat(file)).isSymbolicLink())throw Error('Storage target cannot be a link');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  return file;
 };
 return {async write(key,bytes){await writeFile(await target(key),bytes,{flag:'wx',mode:0o600});},async read(key){return readFile(/* turbopackIgnore: true */ await target(key));},async remove(key){try{await unlink(await target(key));}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}}};
}
