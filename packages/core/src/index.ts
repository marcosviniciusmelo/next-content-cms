import { z } from 'zod';
import type { CMSConfig, NormalizedConfig } from './types.js';
import { CMSError } from './errors.js';
import { validateCollection } from './collections.js';
import { createOperations } from './operations.js';
import type { FindOptions } from './operations.js';
export type * from './types.js';
export { CMSError } from './errors.js';
export { defineCollection } from './collections.js';
export { createRequestContext } from './context.js';
const mount = z.string().regex(/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/, 'Use a static absolute path without trailing slash');
const schema = z.object({
  admin: z.object({ path: mount }).default({ path: '/admin' }),
  api: z.object({ prefix: mount }).default({ prefix: '/api/cms' }),
  collections: z.array(z.object({ slug: z.string().regex(/^[a-z][a-z0-9-]*$/) })).default([]),
  auth: z.object({local:z.object({enabled:z.boolean()}).default({enabled:false})}).default({local:{enabled:false}}),
});
export function defineConfig(input: CMSConfig): NormalizedConfig {
  const plugins=[...(input.plugins??[])];const pluginNames=new Set<string>();
  for(const plugin of plugins){
    if(!/^[a-z][a-z0-9-]*$/.test(plugin.name)||pluginNames.has(plugin.name)||typeof plugin.version!=='string'||typeof plugin.apply!=='function')throw new CMSError('CONFIG_INVALID','Invalid or duplicate plugin');
    pluginNames.add(plugin.name);input=plugin.apply({...input,plugins:[]});
  }
  const result = schema.safeParse(input);
  if (!result.success) throw new CMSError('CONFIG_INVALID', result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; '));
  if (!input.database || !['connect', 'ping', 'close'].every(key => typeof Reflect.get(input.database, key) === 'function')) throw new CMSError('CONFIG_INVALID', 'database must implement connect(), ping() and close()');
  const { admin, api, auth } = result.data;
  const entra=input.auth?.microsoftEntra;
  if(auth.local.enabled&&entra?.enabled)throw new CMSError('CONFIG_INVALID','Choose password sign-in or Microsoft Entra, never both');
  if(input.auth?.recovery&&!auth.local.enabled)throw new CMSError('CONFIG_INVALID','Password recovery requires password sign-in');
  if(entra?.roleMappings!==undefined){
    const validRoles=new Set(['administrator','editor','viewer']);
    const mappings=entra.roleMappings;
    if(!Array.isArray(mappings)||mappings.length>200||new Set(mappings.map(mapping=>mapping?.groupId)).size!==mappings.length||mappings.some(mapping=>!mapping||typeof mapping.groupId!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(mapping.groupId)||typeof mapping.role!=='string'||!validRoles.has(mapping.role)))throw new CMSError('CONFIG_INVALID','Invalid Microsoft Entra role mappings');
  }
  if(entra?.groupMappings!==undefined){const mappings=entra.groupMappings;if(!Array.isArray(mappings)||mappings.length>200||new Set(mappings.map(mapping=>mapping?.entraGroupId)).size!==mappings.length||mappings.some(mapping=>!mapping||typeof mapping.entraGroupId!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(mapping.entraGroupId)||typeof mapping.cmsGroup!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(mapping.cmsGroup)))throw new CMSError('CONFIG_INVALID','Invalid Microsoft Entra CMS group mappings');}
  const pages=input.admin?.pages??[];
  if(!Array.isArray(pages)||pages.some(page=>!page||typeof page!=='object'))throw new CMSError('CONFIG_INVALID','admin.pages must be an array of page definitions');
  const reservedPages=new Set(['collections','users','security','configuration','api-reference','media']);
  if(pages.length>100||new Set(pages.map(page=>page.slug)).size!==pages.length||pages.some(page=>!/^pages\/[a-z][a-z0-9-]*$/.test(page.slug)||reservedPages.has(page.slug)||typeof page.label!=='string'||!page.label.trim()||page.label.length>100||typeof page.component!=='string'||!page.component.trim()||(page.group!==undefined&&(typeof page.group!=='string'||!page.group.trim()||page.group.length>100))||(page.access!==undefined&&typeof page.access!=='function')))throw new CMSError('CONFIG_INVALID','Invalid custom admin page');

  const globals=(input.globals??[]).map(global=>{validateCollection(global);if((input.collections??[]).some(collection=>collection.slug==='global-'+global.slug))throw new CMSError('CONFIG_INVALID','Global storage conflicts with collection');return Object.freeze({...global,singleton:true});});
  if(new Set(globals.map(global=>global.slug)).size!==globals.length)throw new CMSError('CONFIG_INVALID','Duplicate global');
  const collections = (input.collections ?? []).map(collection => {
    try { validateCollection(collection); } catch (error) { if (error instanceof CMSError) throw error; throw new CMSError('CONFIG_INVALID','Invalid collection definition'); }
    return Object.freeze({...collection,...(collection.admin?{admin:Object.freeze({...collection.admin,...(collection.admin.group?{group:collection.admin.group.trim()}:{})})}:{}),fields:Object.freeze([...(collection.fields ?? [])])});
  });
  if (admin.path === api.prefix || admin.path.startsWith(`${api.prefix}/`) || api.prefix.startsWith(`${admin.path}/`)) throw new CMSError('CONFIG_INVALID', 'Admin and API mount paths must not overlap');
  if (new Set(collections.map(c => c.slug)).size !== collections.length) throw new CMSError('CONFIG_INVALID', 'Collection slugs must be unique');
  const validateTargets=(fields:readonly import('./types.js').FieldDefinition[])=>{for(const field of fields){if(field.type==='relationship'&&!collections.some(collection=>collection.slug===field.relationTo))throw new CMSError('CONFIG_INVALID',`Unknown relationship collection: ${field.relationTo}`);validateTargets(field.fields??[]);for(const block of field.blocks??[])validateTargets(block.fields);}};
  for(const collection of [...collections,...globals])validateTargets(collection.fields??[]);
  return Object.freeze({ database: input.database, globals:Object.freeze(globals), admin: Object.freeze({...admin,pages:Object.freeze(pages.map(page=>Object.freeze({...page})))}), api: Object.freeze(api), collections: Object.freeze(collections.map(c => Object.freeze({...c,...(c.tenant?{tenant:Object.freeze({...c.tenant})}:{})}))), auth:Object.freeze({local:Object.freeze(auth.local),...(input.auth?.recovery?{recovery:Object.freeze({...input.auth.recovery})}:{}),...(input.auth?.microsoftEntra?{microsoftEntra:Object.freeze({...input.auth.microsoftEntra,...(input.auth.microsoftEntra.roleMappings?{roleMappings:Object.freeze(input.auth.microsoftEntra.roleMappings.map(mapping=>Object.freeze({...mapping})))}:{})})}: {})}),...(input.media?{media:Object.freeze({...input.media})}:{}) });
}
export function getCMS(config: NormalizedConfig) {
  const operations = createOperations(config);
  const globalOperations=(slug:string)=>{
    const global=config.globals?.find(global=>global.slug===slug);if(!global)throw new CMSError('NOT_FOUND','Global not found');
    const definition={...global,slug:'global-'+slug,singleton:true,access:{...global.access,create:global.access?.update??((context:import('./types.js').RequestContext)=>context.capabilities.includes('cms:admin')),delete:()=>false}};
    return createOperations({...config,collections:[definition]});
  };
  return Object.freeze({ config, ...operations, findGlobal:async(options:{slug:string;context?:import('./types.js').RequestContext})=>globalOperations(options.slug).findByID({collection:'global-'+options.slug,id:'global',...(options.context?{context:options.context}:{})}),
    updateGlobal:async(options:{slug:string;context?:import('./types.js').RequestContext;data:Record<string,unknown>;revision?:number})=>{
      const operations=globalOperations(options.slug),input={collection:'global-'+options.slug,...(options.context?{context:options.context}:{})};
      try{return await operations.update({...input,id:'global',data:options.data,...(options.revision?{revision:options.revision}:{})});}catch(error){if(error instanceof CMSError&&error.code==='NOT_FOUND')return operations.create({...input,data:options.data});throw error;}
    }, count:async (options: FindOptions) => (await operations.find({...options,limit:1})).totalDocs, async checkDatabase() {
    try { await config.database.ping(); } catch { throw new CMSError('DATABASE_UNAVAILABLE', 'Database is unavailable; check server environment and connectivity'); }
  }, close: () => config.database.close() });
}
