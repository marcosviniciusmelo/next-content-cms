import {copyFile,mkdir} from 'node:fs/promises';
await mkdir(new URL('../dist/visual/admin/',import.meta.url),{recursive:true});
await copyFile(new URL('../src/visual/admin/builder.module.css',import.meta.url),new URL('../dist/visual/admin/builder.module.css',import.meta.url));
