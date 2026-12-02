import { randomUUID } from 'node:crypto';
import {AsyncLocalStorage} from 'node:async_hooks';
import {audit} from './security.js';
import {matchesMimeType} from './mime.js';
import {mediaService} from './media.js';
import { CMSError } from './errors.js';
import { createRequestContext } from './context.js';
import { defaultAccess } from './access.js';
import { fieldPaths, serializeFields, validateData, validateWhere } from './collections.js';
import type { CMSDocument, CollectionDefinition, ContentAdapter, DatabaseAdapter, FieldDefinition, NormalizedConfig, Operation, RequestContext, Where } from './types.js';

export interface FindOptions { collection: string; context?: RequestContext; where?: Where; limit?: number; page?: number; sort?: string;select?:readonly string[];depth?:number }
export interface WriteOptions { collection: string; context?: RequestContext; data: Record<string,unknown> }
export interface IDOptions { collection: string; context?: RequestContext; id: string;select?:readonly string[];depth?:number }
const systemFields = ['id','createdAt','updatedAt','createdBy','_status','_revision'];
function contentAdapter(database: DatabaseAdapter): DatabaseAdapter & ContentAdapter {
  if (!['findDocuments','insertDocument','replaceDocument','deleteDocument'].every(key => typeof Reflect.get(database,key) === 'function')) throw new CMSError('DATABASE_UNAVAILABLE','Content storage is unavailable');
  return database as DatabaseAdapter & ContentAdapter;
}
const intersect = (...where: Where[]): Where => ({and:where});
const hookDepth=new AsyncLocalStorage<number>();
const populationBudget=new AsyncLocalStorage<{remaining:number}>();
export function createOperations(config: NormalizedConfig) {
  const definition = (slug: string) => {
    const collection = config.collections.find(c => c.slug === slug);
    if (!collection) throw new CMSError('NOT_FOUND','Collection not found'); return collection;
  };
  const paths = (collection: CollectionDefinition) => new Set([...systemFields,...fieldPaths(collection.fields ?? [])]);
  const publication = (collection: CollectionDefinition, context: RequestContext) => {
    if (!collection.drafts || context.capabilities.includes('cms:admin') || context.capabilities.includes('cms:read')) return {};
    return {publication:context.identity && context.capabilities.includes('cms:read-own') ? {ownUserId:context.identity.id} : {}};
  };
  const snapshot = (document: CMSDocument): CMSDocument => { const {_published: ignored,_unique: reservations,...data} = document; return data as CMSDocument; };
  function reserve(collection:CollectionDefinition,document:CMSDocument):CMSDocument {
    const reservations:Record<string,import('./types.js').JSONValue>={};
    const published=document._published as CMSDocument|undefined;
    for(const field of collection.fields??[])if(field.unique){const values=[document[field.name],published?.[field.name]].filter(value=>value!==undefined&&value!==null);if(values.length)reservations[field.name]=[...new Set(values)];}
    return {...document,_unique:reservations};
  }
  async function archive(collection:CollectionDefinition,document:CMSDocument){
    const adapter=contentAdapter(config.database);
    if(!adapter.archiveDocument)throw new CMSError('DATABASE_UNAVAILABLE','Version storage is unavailable');
    await adapter.archiveDocument(collection.slug,document);
  }
  async function beforeChange(collection:CollectionDefinition,data:Record<string,import('./types.js').JSONValue>,context:RequestContext,operation:'create'|'update',original?:CMSDocument){
    if(!collection.hooks?.beforeChange)return data;
    const result=await collection.hooks.beforeChange({data:structuredClone(data),context,operation,...(original?{original:structuredClone(snapshot(original))}:{})});
    const trusted=(fields:readonly FieldDefinition[]):FieldDefinition[]=>fields.map(field=>({...field,readOnly:false,access:{},...(field.fields?{fields:trusted(field.fields)}:{})}));
    return validateData(trusted(collection.fields??[]),result,context,operation,{},true);
  }
  function matchesTenant(collection:CollectionDefinition,data:Record<string,unknown>,context:RequestContext):boolean {
    const tenant=collection.tenant;
    if(!tenant||tenant.bypassAdmin&&context.capabilities.includes('cms:admin'))return true;
    if(!context.identity)return false;
    const source=tenant.identityField==='id'?context.identity.id:tenant.identityField==='email'?context.identity.email:context.identity.groups??[];
    return Array.isArray(source)?typeof data[tenant.documentField]==='string'&&source.includes(data[tenant.documentField] as string):data[tenant.documentField]===source;
  }
  async function access(collection: CollectionDefinition, operation: Operation, context: RequestContext): Promise<Where> {
    if(context.apiKey&&(!context.apiKey.collections.includes(collection.slug)||!context.apiKey.operations.includes(operation)))throw new CMSError('FORBIDDEN','API key scope denied');
    const policy = collection.access?.[operation];
    const result = policy ? await policy(context) : defaultAccess(operation,context);
    if (result === false) throw new CMSError('FORBIDDEN','Access denied');
    if (result !== true && (result === null || typeof result !== 'object')) throw new CMSError('FORBIDDEN','Access denied');
    if(operation==='create'&&result!==true)throw new CMSError('FORBIDDEN','Create requires an explicit access decision');
    let filter=result === true ? {} : validateWhere(result,paths(collection));
    const tenant=collection.tenant;
    if(tenant&&!(tenant.bypassAdmin&&context.capabilities.includes('cms:admin'))){
      const identity=context.identity;if(!identity)throw new CMSError('FORBIDDEN','Tenant access requires an identity');
      const source=tenant.identityField==='id'?identity.id:tenant.identityField==='email'?identity.email:identity.groups??[];
      if(Array.isArray(source)){if(!source.length)throw new CMSError('FORBIDDEN','Tenant access denied');filter=intersect(filter,{[tenant.documentField]:{in:source}});}
      else filter=intersect(filter,{[tenant.documentField]:{equals:source as string}});
    }
    if(operation==='read'&&collection.visibilityField&&!context.capabilities.includes('cms:admin')&&!context.capabilities.includes('cms:read')){
      const audience=`${collection.visibilityField}.access.audience`,groups=`${collection.visibilityField}.access.adGroups`;
      return intersect(filter,{or:[{[audience]:{equals:null}},{[audience]:{equals:'all'}},...(context.identity&&context.capabilities.includes('cms:read-own')?[{createdBy:{equals:context.identity.id}}]:[]),...(context.identity?.groups?.length?[{and:[{[audience]:{equals:'adGroups'}},{[groups]:{in:context.identity.groups}}]}]:[])]});
    }
    return filter;
  }
  async function readablePaths(fields: readonly FieldDefinition[], context: RequestContext, prefix = ''): Promise<string[]> {
    const names: string[] = [];
    for (const field of fields) if (!field.access?.read || await field.access.read(context)) {
      names.push(`${prefix}${field.name}`);
      if (['group','tabs','collapsible'].includes(field.type)) names.push(...await readablePaths(field.fields ?? [],context,`${prefix}${field.name}.`));
    }
    return names;
  }
  const output = async (collection: CollectionDefinition, document: CMSDocument, context: RequestContext): Promise<CMSDocument> => await serializeFields(collection.fields ?? [],document,context) as CMSDocument;
  async function present(collection:CollectionDefinition,document:CMSDocument,context:RequestContext,options:{select?:readonly string[];depth?:number}):Promise<CMSDocument>{
    const depth=options.depth??0;if(!Number.isInteger(depth)||depth<0||depth>2)throw new CMSError('VALIDATION_ERROR','Use depth 0–2');
    const data=await output(collection,document,context);
    if(options.select){const allowed=new Set([...systemFields,...await readablePaths(collection.fields??[],context)]);if(options.select.length>100||options.select.some(field=>!allowed.has(field)||field.includes('.')))throw new CMSError('VALIDATION_ERROR','Invalid selected fields');for(const key of Object.keys(data))if(key!=='id'&&!options.select.includes(key))delete data[key];}
    if(depth)await populate(collection.fields??[],data,context,depth);
    return data;
  }
  async function populate(fields:readonly FieldDefinition[],data:Record<string,import('./types.js').JSONValue>,context:RequestContext,depth:number):Promise<void>{
    for(const field of fields){const value=data[field.name];
      if(field.type==='relationship'){
        const resolve=async(id:import('./types.js').JSONValue):Promise<import('./types.js').JSONValue>=>{if(typeof id!=='string'||!id)return id;const budget=populationBudget.getStore();if(budget&&--budget.remaining<0)throw new CMSError('VALIDATION_ERROR','Relationship expansion exceeds 500 documents; reduce depth or limit');try{return await operations.findByID({collection:field.relationTo!,id,context,depth:depth-1});}catch(error){if(error instanceof CMSError&&['FORBIDDEN','NOT_FOUND'].includes(error.code))return null;throw error;}};
        if(field.hasMany&&Array.isArray(value))data[field.name]=await Promise.all(value.map(resolve));else if(typeof value==='string')data[field.name]=await resolve(value);
      }else if(['group','tabs','collapsible'].includes(field.type)&&value&&typeof value==='object'&&!Array.isArray(value))await populate(field.fields??[],value,context,depth);
      else if(['array','blocks'].includes(field.type)&&Array.isArray(value))for(const item of value)if(item&&typeof item==='object'&&!Array.isArray(item))await populate(field.type==='blocks'?field.blocks?.find(block=>block.slug===item.blockType)?.fields??[]:field.fields??[],item,context,depth);
    }
  }
  async function relationships(fields: readonly FieldDefinition[], data: Record<string,unknown>, context: RequestContext): Promise<void> {
    for (const field of fields) {
      const value = data[field.name];
      if(['media','file'].includes(field.type))for(const id of field.hasMany&&Array.isArray(value)?value:[value])if(typeof id==='string'&&id)try{const media=await mediaService(config,context).describe(id);if(!matchesMimeType(String(media.mime),field.mimeTypes))throw new CMSError('VALIDATION_ERROR','File MIME type is not allowed');}catch{throw new CMSError('VALIDATION_ERROR',`Invalid or unsupported media type: ${field.name}`);}
      if (field.type === 'relationship') for(const id of field.hasMany&&Array.isArray(value)?value:[value])if(typeof id==='string'&&id){
        try { await operations.findByID({collection:field.relationTo ?? '',id,context}); }
        catch(error) {if(error instanceof CMSError&&['FORBIDDEN','NOT_FOUND','VALIDATION_ERROR'].includes(error.code))throw new CMSError('VALIDATION_ERROR',`Invalid relationship: ${field.name}`);throw error;}
      }
      if (['group','tabs','collapsible'].includes(field.type) && value && typeof value === 'object' && !Array.isArray(value)) await relationships(field.fields ?? [],value as Record<string,unknown>,context);
      if(['array','blocks'].includes(field.type)&&Array.isArray(value))for(const item of value)if(item&&typeof item==='object'&&!Array.isArray(item)){const block=field.blocks?.find(block=>block.slug===(item as Record<string,unknown>).blockType);await relationships(block?.fields??field.fields??[],item as Record<string,unknown>,context);}
    }
  }
  async function load(options: IDOptions, operation: Operation) {
    const collection = definition(options.collection); const context = options.context ?? createRequestContext();
    if (typeof options.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(options.id)) throw new CMSError('VALIDATION_ERROR','Invalid document ID');
    const policy = await access(collection,operation,context);
    const where = intersect(policy,{id:{equals:options.id}},...(context.identity ? [] : [{_status:{equals:'published'}}]));
    const result = await contentAdapter(config.database).findDocuments({collection:collection.slug,where,limit:1,offset:0,sort:{id:1},count:false,...(operation==='read'?publication(collection,context):{})});
    const document = result.docs[0]; if (!document) throw new CMSError('NOT_FOUND','Document not found');
    return { collection,context,document,where };
  }
  const operations = {
    async versions(options:IDOptions){
      const {collection,context,document}=await load(options,'update');
      const adapter=contentAdapter(config.database);
      if(!adapter.documentVersions)throw new CMSError('DATABASE_UNAVAILABLE','Version storage is unavailable');
      const versions=await adapter.documentVersions(collection.slug,document.id,50);
      return Promise.all([document,...versions.filter(version=>version._revision<document._revision)].filter(version=>matchesTenant(collection,version,context)).map(version=>output(collection,version,context)));
    },
    async restore(options:IDOptions & {revision:number;expectedRevision?:number}){
      const {collection,context,document}=await load(options,'update');
      if(!Number.isSafeInteger(options.revision)||options.revision<1)throw new CMSError('VALIDATION_ERROR','Invalid revision');
      if(options.expectedRevision!==document._revision)throw new CMSError('CONFLICT','Document changed; reload before restoring');
      const adapter=contentAdapter(config.database);
      if(!adapter.documentVersion)throw new CMSError('DATABASE_UNAVAILABLE','Version storage is unavailable');
      const version=await adapter.documentVersion(collection.slug,document.id,options.revision);
      if(!version||!matchesTenant(collection,version,context)||version._revision>=document._revision)throw new CMSError('NOT_FOUND','Version not found');
      const writable=async(fields:readonly FieldDefinition[],source:Record<string,unknown>):Promise<Record<string,unknown>>=>{
        const data:Record<string,unknown>={};
        for(const field of fields)if(!field.readOnly&&(!field.access?.update||await field.access.update(context))&&Object.hasOwn(source,field.name))data[field.name]=['group','tabs','collapsible'].includes(field.type)?await writable(field.fields??[],source[field.name] as Record<string,unknown>):source[field.name];
        return data;
      };
      return operations.update({...options,context,data:await writable(collection.fields??[],version),replace:true,revision:document._revision});
    },
    async canAccess(options:{collection:string;operation:Operation;context?:RequestContext;id?:string}):Promise<boolean>{
      try{
        const policy=await access(definition(options.collection),options.operation,options.context??createRequestContext());
        if(options.id&&Object.keys(policy).length){await load({collection:options.collection,id:options.id,...(options.context?{context:options.context}:{})},options.operation);return true;}

        return true;
      }catch(error){if(error instanceof CMSError&&['FORBIDDEN','NOT_FOUND'].includes(error.code))return false;throw error;}
    },
    async find(options: FindOptions) {
      const collection = definition(options.collection); const context = options.context ?? createRequestContext();
      const policy = await access(collection,'read',context);
      const allowed = new Set([...systemFields,...await readablePaths(collection.fields ?? [],context)]);
      const requested = validateWhere(options.where ?? {},allowed);
      const page = options.page ?? 1, limit = options.limit ?? 20;
      if (!Number.isInteger(page) || page < 1 || page > 10_000 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new CMSError('VALIDATION_ERROR','Use page 1–10000 and limit 1–100');
      const sortValue = options.sort ?? '-updatedAt'; const sortField = sortValue.replace(/^-/,'');
      if (!allowed.has(sortField)) throw new CMSError('VALIDATION_ERROR','Invalid sort field');
      const where = intersect(policy,requested,...(context.identity ? [] : [{_status:{equals:'published'}}]));
      const sort: Record<string,1|-1> = {[sortField]:sortValue.startsWith('-') ? -1 : 1}; if (sortField !== 'id') sort.id = 1;
      const result = await contentAdapter(config.database).findDocuments({collection:collection.slug,where,limit,offset:(page-1)*limit,sort,...publication(collection,context)});
      return {docs:await Promise.all(result.docs.map(doc => present(collection,doc,context,options))),totalDocs:result.totalDocs,page,limit,totalPages:Math.ceil(result.totalDocs/limit)};
    },
    async findByID(options: IDOptions):Promise<CMSDocument> { const {collection,context,document} = await load(options,'read'); return present(collection,document,context,options); },
    async create(options: WriteOptions) {
      const collection = definition(options.collection); const context = options.context ?? createRequestContext();
      await access(collection,'create',context);
      const data = await beforeChange(collection,await validateData(collection.fields ?? [],options.data,context,'create'),context,'create');
      if(!matchesTenant(collection,data,context))throw new CMSError('FORBIDDEN','Document tenant does not match the current identity');
      await relationships(collection.fields ?? [],data,context);
      const now = new Date().toISOString();
      const document: CMSDocument = {...data,id:collection.singleton?'global':randomUUID(),createdAt:now,updatedAt:now,createdBy:context.identity?.id ?? null,_status:collection.drafts ? 'draft' : 'published',_revision:1};
      const stored = await contentAdapter(config.database).insertDocument(collection.slug,reserve(collection,document),(collection.fields ?? []).filter(f => f.unique).map(f => f.name));
      await collection.hooks?.afterChange?.({document:snapshot(stored),context,operation:'create'});
      return output(collection,stored,context);
    },
    async update(options: IDOptions & {data: Record<string,unknown>; replace?: boolean; revision?: number}) {
      const {collection,context,document,where} = await load(options,'update');
      if (options.revision !== undefined && options.revision !== document._revision) throw new CMSError('CONFLICT','Document changed; reload before saving');
      const oldData = Object.fromEntries((collection.fields ?? []).filter(f => Object.hasOwn(document,f.name)).map(f => [f.name,document[f.name]]));
      const data = await beforeChange(collection,await validateData(collection.fields ?? [],options.data,context,'update',oldData,options.replace ?? false),context,'update',document);
      if(!matchesTenant(collection,data,context))throw new CMSError('FORBIDDEN','Document tenant does not match the current identity');
      await relationships(collection.fields ?? [],data,context);
      // Removing a schema field must not silently purge existing storage data.
      // Explicit migrations own removal; serializers still hide undeclared fields.
      const declared=new Set([...(collection.fields??[]).map(field=>field.name),...systemFields,'_published','_unique']);
      const retained=Object.fromEntries(Object.entries(document).filter(([name])=>!declared.has(name)));
      const changed: CMSDocument = {...retained,...data,id:document.id,createdAt:document.createdAt,updatedAt:new Date().toISOString(),createdBy:document.createdBy,_status:document._status,_revision:document._revision+1};
      if(collection.drafts && document._status==='published') changed._published = document._published ?? snapshot(document);
      await archive(collection,document);
      const stored = await contentAdapter(config.database).replaceDocument(collection.slug,intersect(where,{_revision:{equals:document._revision}}),reserve(collection,changed));
      if (!stored) throw new CMSError('CONFLICT','Document changed; reload before saving');
      await collection.hooks?.afterChange?.({document:snapshot(stored),context,operation:'update'});
      return output(collection,stored,context);
    },
    async delete(options: IDOptions & {revision?:number}) {
      const {collection,context,document,where} = await load(options,'delete');
      if(options.revision!==undefined&&options.revision!==document._revision)throw new CMSError('CONFLICT','Document changed; reload before deleting');
      await collection.hooks?.beforeDelete?.({document:snapshot(document),context});
      await archive(collection,document);
      const stored = await contentAdapter(config.database).deleteDocument(collection.slug,intersect(where,{_revision:{equals:document._revision}}));
      if (!stored) throw new CMSError('CONFLICT','Document changed; reload before deleting');
      await collection.hooks?.afterDelete?.({document:snapshot(stored),context});
      return output(collection,stored,context);
    },
    async publish(options: IDOptions & {published?: boolean;revision?:number}) {
      const {collection,context,document,where} = await load(options,'publish');
      if(options.revision!==undefined&&options.revision!==document._revision)throw new CMSError('CONFLICT','Document changed; reload before publishing');
      const updated: CMSDocument = {...document,_status:options.published === false ? 'draft' as const : 'published' as const,_revision:document._revision+1,updatedAt:new Date().toISOString()};
      if(collection.drafts) {
        if(options.published===false) delete updated._published;
        else updated._published=snapshot(updated);
      }
      await archive(collection,document);
      const stored = await contentAdapter(config.database).replaceDocument(collection.slug,intersect(where,{_revision:{equals:document._revision}}),reserve(collection,updated));
      if (!stored) throw new CMSError('CONFLICT','Document changed; reload before publishing');
      await collection.hooks?.afterChange?.({document:snapshot(stored),context,operation:'publish'});
      return output(collection,stored,context);
    },
  };
  // Shared across nested CMS instances, so a hook cannot evade recursion bounds
  // by constructing a second runtime. Identity remains explicit on every call.
  return Object.fromEntries(Object.entries(operations).map(([name,operation])=>[name,(...args:unknown[])=>{
    const depth=hookDepth.getStore()??0;
    if(depth>=12)throw new CMSError('VALIDATION_ERROR','Operation recursion limit exceeded');
    return hookDepth.run(depth+1,()=>populationBudget.run(populationBudget.getStore()??{remaining:500},async()=>{
      const result=await Reflect.apply(operation,operations,args);
      if(['create','update','delete','publish','restore'].includes(name)&&typeof Reflect.get(config.database,'putSystemRecord')==='function'){
        const input=args[0] as IDOptions;
        await audit(config.database,input.context??createRequestContext(),`content.${name}`,{collection:input.collection,id:(result as CMSDocument).id,revision:(result as CMSDocument)._revision});
      }
      return result;
    }));
  }])) as typeof operations;
}
