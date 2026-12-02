import {mkdir,writeFile,lstat} from 'node:fs/promises';
import path from 'node:path';
import {inspectProject} from './installer.mjs';
export async function scaffold(root,command,name,apply){
 if(typeof name!=='string'||!/^[a-z][a-z0-9-]{0,60}$/.test(name))throw Error('Use --name with a lowercase slug');
 const project=await inspectProject(root);const directory=project.app==='src/app'?'src/cms':'cms';
 const relative=`${directory}/${command==='create:collection'?'collections':'plugins'}/${name}.ts`;
 let current=root;for(const part of relative.split('/')){current=path.join(current,part);try{if((await lstat(current)).isSymbolicLink())throw Error('Unsafe path');}catch(error){if(error.code!=='ENOENT')throw error;}}
 const target=path.join(root,relative);
 const content=command==='create:collection'?`import {defineCollection} from '@next-content-cms/core';\nexport const collection = defineCollection({slug:'${name}',fields:[{name:'title',type:'text',required:true}]});\n`:`import type {CMSConfig} from '@next-content-cms/core/types';\nexport const plugin = {name:'${name}',version:'1.0.0',apply(config:CMSConfig):CMSConfig{return config;}};\n`;
 if(!apply)return `Preview: ${relative}\n${content}Run with --apply, then register the export in cms.config.ts.`;
 await mkdir(path.dirname(target),{recursive:true});await writeFile(target,content,{flag:'wx'});return `Created ${relative}. Register its export in cms.config.ts.`;
}
