import { CMSError } from './errors.js';
import {uploadMimeTypes} from './types.js';
import type { CollectionDefinition, FieldDefinition, JSONValue, RequestContext, Where } from './types.js';

const safeName = /^[a-z][a-zA-Z0-9_]*$/;
const reserved = new Set(['id','createdAt','updatedAt','createdBy','_status','_revision','constructor','prototype','__proto__']);
export const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
export function validateCollection(collection: CollectionDefinition): void {
  if(collection.admin!==undefined&&(!record(collection.admin)||(collection.admin.group!==undefined&&(typeof collection.admin.group!=='string'||!collection.admin.group.trim()||collection.admin.group.length>100))))throw new CMSError('CONFIG_INVALID','Collection admin.group must be a non-empty string of at most 100 characters');
  if (!/^[a-z][a-z0-9-]*$/.test(collection.slug)) throw new CMSError('CONFIG_INVALID','Invalid collection slug');
  if(collection.admin?.hidden!==undefined&&typeof collection.admin.hidden!=='boolean')throw new CMSError('CONFIG_INVALID','Collection admin.hidden must be boolean');
  if(collection.admin?.navigation!==undefined&&!['default','relations'].includes(collection.admin.navigation))throw new CMSError('CONFIG_INVALID','Use admin.navigation default or relations');
  const walk = (fields: readonly FieldDefinition[], depth = 0) => {
    if (depth > 8 || fields.length > 100) throw new CMSError('CONFIG_INVALID','Collection schema is too large');
    const names = new Set<string>();
    for (const field of fields) {
      if (!safeName.test(field.name) || reserved.has(field.name) || names.has(field.name)) throw new CMSError('CONFIG_INVALID',`Invalid or duplicate field: ${field.name}`);
      names.add(field.name);
      if(field.admin?.width!==undefined){const width=field.admin.width;const percentage=typeof width==='number'?width:typeof width==='string'&&/^\d+(?:\.\d+)?%$/.test(width)?Number(width.slice(0,-1)):NaN;if(!Number.isFinite(percentage)||percentage<1||percentage>100)throw new CMSError('CONFIG_INVALID','Field admin.width must be a percentage from 1 to 100');}
      if(field.admin?.sidebar!==undefined&&typeof field.admin.sidebar!=='boolean')throw new CMSError('CONFIG_INVALID','Field admin.sidebar must be boolean');
      if(field.mimeTypes!==undefined&&(!['media','file'].includes(field.type)||!Array.isArray(field.mimeTypes)||!field.mimeTypes.length||field.mimeTypes.length>uploadMimeTypes.length||field.mimeTypes.some(value=>!uploadMimeTypes.includes(value))))throw new CMSError('CONFIG_INVALID',`mimeTypes accepts only: ${uploadMimeTypes.join(', ')}`);
      if(field.maxFiles!==undefined&&(!['media','file'].includes(field.type)||!field.hasMany||!Number.isInteger(field.maxFiles)||field.maxFiles<1||field.maxFiles>100))throw new CMSError('CONFIG_INVALID','maxFiles requires a multiple media/file field and must be 1–100');
      if(field.maxSize!==undefined&&(!['media','file'].includes(field.type)||!Number.isSafeInteger(field.maxSize)||field.maxSize<1||field.maxSize>1_073_741_824))throw new CMSError('CONFIG_INVALID','maxSize requires a media/file field and must be 1 byte–1 GB');
      if(field.imageSizes!==undefined&&(!['media'].includes(field.type)||!Array.isArray(field.imageSizes)||!field.imageSizes.length||field.imageSizes.length>20||new Set(field.imageSizes.map(size=>size.name)).size!==field.imageSizes.length||field.imageSizes.some(size=>!size||!/^[-a-z0-9]{1,64}$/.test(size.name)||!Number.isInteger(size.width)||!Number.isInteger(size.height)||size.width<1||size.height<1||size.width>10000||size.height>10000||(size.crop!==undefined&&typeof size.crop!=='boolean'))))throw new CMSError('CONFIG_INVALID','imageSizes requires 1–20 unique media sizes with name, width, height and optional crop');

      if (!['text','textarea','richText','number','boolean','checkbox','date','select','multiSelect','radio','email','url','code','color','file','media','relationship','array','group','tabs','collapsible','blocks','custom','json'].includes(field.type)) throw new CMSError('CONFIG_INVALID',`Unknown field type: ${field.type}`);
      if (['group','array','tabs','collapsible'].includes(field.type)) walk(field.fields ?? [], depth + 1);
      if(field.type==='blocks'){if(!field.blocks?.length||new Set(field.blocks.map(block=>block.slug)).size!==field.blocks.length)throw new CMSError('CONFIG_INVALID','Blocks require unique definitions');for(const block of field.blocks){if(!/^[a-z][a-z0-9-]*$/.test(block.slug))throw new CMSError('CONFIG_INVALID','Invalid block slug');walk(block.fields,depth+1);}}
      if(['group','array','tabs','collapsible','blocks','json','custom','richText','multiSelect'].includes(field.type)&&field.unique)throw new CMSError('CONFIG_INVALID','Unique requires a scalar field');
      if(field.type==='custom'&&(!field.validate||!field.admin?.component))throw new CMSError('CONFIG_INVALID','Custom fields require validate and admin.component');
      if (['select','multiSelect','radio'].includes(field.type) && (!field.options?.length || field.options.some(option => typeof option !== 'string'))) throw new CMSError('CONFIG_INVALID',`Select options required: ${field.name}`);
      if (field.type === 'relationship' && (typeof field.relationTo!=='string'||!/^[a-z][a-z0-9-]*$/.test(field.relationTo))) throw new CMSError('CONFIG_INVALID',`Relationship target required: ${field.name}`);
      if(field.hasMany!==undefined&&(!['relationship','file','media'].includes(field.type)||typeof field.hasMany!=='boolean'))throw new CMSError('CONFIG_INVALID','hasMany is a boolean relationship or upload option');
      if(field.hasMany&&field.unique)throw new CMSError('CONFIG_INVALID','Unique requires a scalar field');
    }
  };
  walk(collection.fields ?? []);
  if(collection.tenant!==undefined&&!record(collection.tenant))throw new CMSError('CONFIG_INVALID','tenant must be an object');
  if(collection.tenant){const tenant=collection.tenant,field=collection.fields?.find(item=>item.name===tenant.documentField);if(!field||!['text','email','select','radio','relationship'].includes(field.type)||field.hasMany||!['id','email','groups'].includes(tenant.identityField)||tenant.bypassAdmin!==undefined&&typeof tenant.bypassAdmin!=='boolean')throw new CMSError('CONFIG_INVALID','tenant requires a top-level scalar documentField and identityField id, email or groups');}
  if(collection.visibilityField&&!collection.fields?.some(field=>field.name===collection.visibilityField&&field.type==='json'))throw new CMSError('CONFIG_INVALID','Visibility requires a JSON document field');
}
export function defineCollection<const T extends CollectionDefinition>(collection: T): T { validateCollection(collection); return collection; }

function json(value: unknown, depth = 0): JSONValue {
  if (depth > 20) throw new CMSError('VALIDATION_ERROR','JSON depth exceeds limit');
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return value;
  if (Array.isArray(value)) return value.map(item => json(item,depth + 1));
  if (record(value)) {
    const result: Record<string,JSONValue> = {};
    for (const [key,item] of Object.entries(value)) { if (['__proto__','prototype','constructor'].includes(key) || key.startsWith('$')) throw new CMSError('VALIDATION_ERROR','Unsafe JSON key'); result[key] = json(item,depth + 1); }
    return result;
  }
  throw new CMSError('VALIDATION_ERROR','Invalid JSON value');
}
async function protectedChildren(fields: readonly FieldDefinition[], context: RequestContext, operation: 'create'|'update'): Promise<boolean> {
  for(const field of fields)if(field.readOnly || (field.access?.[operation] && !await field.access[operation](context)) || (field.fields && await protectedChildren(field.fields,context,operation)))return true;
  return false;
}
export async function validateData(fields: readonly FieldDefinition[], input: unknown, context: RequestContext, operation: 'create'|'update', previous: Record<string,unknown> = {}, replace = false): Promise<Record<string,JSONValue>> {
  if (!record(input)) throw new CMSError('VALIDATION_ERROR','Expected an object');
  const allowed = new Set(fields.map(f => f.name));
  for (const name of Object.keys(input)) if (!allowed.has(name)) throw new CMSError('VALIDATION_ERROR',`Unknown or protected field: ${name}`);
  const result: Record<string,JSONValue> = {};
  for (const field of fields) {
    const supplied = Object.hasOwn(input,field.name);
    const protectedWrite = field.readOnly || (field.access?.[operation] && !await field.access[operation](context));
    if (supplied && protectedWrite) throw new CMSError('FORBIDDEN',`Field is read-only: ${field.name}`);
    const previousValue = previous[field.name];
    if(!supplied && replace && ['group','tabs','collapsible'].includes(field.type) && record(previousValue) && await protectedChildren(field.fields??[],context,operation)){result[field.name]=json(previousValue);continue;}
    const value = supplied ? input[field.name] : (!replace || protectedWrite) && Object.hasOwn(previous,field.name) ? previous[field.name] : field.defaultValue;
    if (value === undefined || value === null || value === '') {
      if (field.required) throw new CMSError('VALIDATION_ERROR',`${field.label ?? field.name} is required`);
      if (value !== undefined) result[field.name] = value === '' ? '' : null;
      continue;
    }
    let normalized: JSONValue;
    switch (field.type) {
      case 'media':case 'file':case 'relationship': {
        const validID=(id:unknown):id is string=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
        if(field.hasMany){const maximum=field.maxFiles??100;if(!Array.isArray(value)||value.length>maximum||value.some(id=>!validID(id))||(field.required&&!value.length))throw new CMSError('VALIDATION_ERROR',`${field.name} requires ${field.required?`1–${maximum}`:`0–${maximum}`} document IDs`);normalized=[...new Set(value)] as string[];}
        else {if(!validID(value))throw new CMSError('VALIDATION_ERROR',`${field.name} requires a document ID`);normalized=value;}
        break;
      }
      case 'text': case 'textarea':case 'code':case 'email':case 'url':case 'color':
        if (typeof value !== 'string' || value.length > 100_000) throw new CMSError('VALIDATION_ERROR',`${field.name} must be text`);
        if(field.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))throw new CMSError('VALIDATION_ERROR','Enter a valid email');
        if(field.type==='url'&&!/^https?:\/\/[^\s]+$/i.test(value)&&!/^\/(?!\/)[^\\\s]*$/.test(value))throw new CMSError('VALIDATION_ERROR','Enter a safe URL');
        if(field.type==='color'&&!/^#[a-f0-9]{6}$/i.test(value))throw new CMSError('VALIDATION_ERROR','Enter a hex color');
        normalized = value; break;
      case 'number': if (typeof value !== 'number' || !Number.isFinite(value)) throw new CMSError('VALIDATION_ERROR',`${field.name} must be a number`); normalized = value; break;
      case 'boolean':case 'checkbox': if (typeof value !== 'boolean') throw new CMSError('VALIDATION_ERROR',`${field.name} must be true or false`); normalized = value; break;
      case 'date': if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw new CMSError('VALIDATION_ERROR',`${field.name} must be a date`); normalized = new Date(value).toISOString(); break;
      case 'select':case 'radio': if (typeof value !== 'string' || !field.options?.includes(value)) throw new CMSError('VALIDATION_ERROR',`${field.name} has an invalid option`); normalized = value; break;
      case 'multiSelect':if(!Array.isArray(value)||value.length>100||value.some(item=>typeof item!=='string'||!field.options?.includes(item)))throw new CMSError('VALIDATION_ERROR','Invalid selected values');normalized=[...new Set(value)] as string[];break;
      case 'group':case 'tabs':case 'collapsible': {
        const inherited = supplied ? (record(previousValue) ? previousValue : {}) : (record(value) ? value : {});
        normalized = await validateData(field.fields ?? [],supplied ? value : {},context,operation,inherited,replace && supplied); break;
      }
      case 'array':case 'blocks': {
        if(!Array.isArray(value)||value.length>200)throw new CMSError('VALIDATION_ERROR','Use an array with at most 200 items');
        normalized=await Promise.all(value.map(async(item,index)=>{
          if(!record(item))throw new CMSError('VALIDATION_ERROR','Invalid array item');
          const block=field.type==='blocks'?field.blocks?.find(block=>block.slug===item.blockType):undefined;
          if(field.type==='blocks'&&!block)throw new CMSError('VALIDATION_ERROR','Unknown block type');
          const {blockType,...content}=item;
          const previousItem=Array.isArray(previousValue)?previousValue[index]:undefined;
          const before=record(previousItem)&&(!block||previousItem.blockType===block.slug)?previousItem:{};
          const result=await validateData(block?.fields??field.fields??[],field.type==='blocks'?content:item,context,operation,before,true);
          return block?{blockType:block.slug,...result}:result;
        }));break;
      }
      case 'richText': {
        if(!Array.isArray(value)||value.length>500)throw new CMSError('VALIDATION_ERROR','Invalid rich text');
        for(const block of value){
          if(!record(block)||!['paragraph','heading','listItem','quote','code'].includes(String(block.type))||!Array.isArray(block.children)||block.children.length>1000||Object.keys(block).some(key=>!['type','children','level','align','list','indent'].includes(key)))throw new CMSError('VALIDATION_ERROR','Invalid rich text block');
          if(block.level!==undefined&&(!Number.isInteger(block.level)||Number(block.level)<1||Number(block.level)>6)||block.align!==undefined&&!['left','center','right','justify'].includes(String(block.align))||block.list!==undefined&&!['bullet','ordered'].includes(String(block.list))||block.indent!==undefined&&(!Number.isInteger(block.indent)||Number(block.indent)<0||Number(block.indent)>6))throw new CMSError('VALIDATION_ERROR','Invalid rich text layout');
          for(const span of block.children)if(!record(span)||typeof span.text!=='string'||span.text.length>100000||Object.entries(span).some(([key,item])=>key==='text'?typeof item!=='string':key==='link'?typeof item!=='string'||item.length>2000||!/^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|#)[^\s\\<>"']+$/i.test(item):!['bold','italic','underline','strike','code'].includes(key)||typeof item!=='boolean'))throw new CMSError('VALIDATION_ERROR','Invalid rich text span');
        }
        normalized=json(value);break;
      }
      case 'json':case 'custom': normalized = json(value); break;
    }
    if(field.validate)try{await field.validate(normalized,context);}catch{throw new CMSError('VALIDATION_ERROR',`Invalid value: ${field.name}`);}
    result[field.name] = normalized;
  }
  return result;
}
export async function serializeFields(fields: readonly FieldDefinition[], document: Record<string,JSONValue>, context: RequestContext): Promise<Record<string,JSONValue>> {
  const output: Record<string,JSONValue> = {};
  for (const key of ['id','createdAt','updatedAt','createdBy','_status','_revision',...fields.map(field => field.name)]) if (Object.hasOwn(document,key)) output[key] = document[key]!;
  for (const field of fields) {
    if (field.access?.read && !await field.access.read(context)) delete output[field.name];
    else if (['group','tabs','collapsible'].includes(field.type) && record(output[field.name])) output[field.name] = await serializeFields(field.fields ?? [],output[field.name] as Record<string,JSONValue>,context);
    else if(['array','blocks'].includes(field.type)&&Array.isArray(output[field.name]))output[field.name]=await Promise.all((output[field.name] as JSONValue[]).map(async item=>{if(!record(item))return null;const block=field.type==='blocks'?field.blocks?.find(block=>block.slug===item.blockType):undefined;return {...(block?{blockType:block.slug}:{}),...await serializeFields(block?.fields??field.fields??[],item as Record<string,JSONValue>,context)};}));
  }
  return output;
}
export function fieldPaths(fields: readonly FieldDefinition[], prefix = ''): string[] { return fields.flatMap(f => [`${prefix}${f.name}`,...(['group','tabs','collapsible'].includes(f.type) ? fieldPaths(f.fields ?? [],`${prefix}${f.name}.`) : [])]); }
export function validateWhere(input: unknown, allowed: ReadonlySet<string>): Where {
  let remaining = 200;
  const scalar = (value: unknown): boolean => value === null || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)) || (typeof value === 'string' && value.length <= 10_000);
  const visit = (input: unknown, depth = 0): Where => {
  if (--remaining < 0) throw new CMSError('VALIDATION_ERROR','Filter exceeds complexity limit');
  if (!record(input) || depth > 8 || Object.keys(input).length > 30) throw new CMSError('VALIDATION_ERROR','Invalid filter');
  if (Object.hasOwn(input,'and') || Object.hasOwn(input,'or')) {
    const key = Object.hasOwn(input,'and') ? 'and' : 'or'; const entries = input[key];
    if (Object.keys(input).length !== 1 || !Array.isArray(entries) || entries.length > 30 || !entries.length) throw new CMSError('VALIDATION_ERROR','Invalid filter group');
    return {[key]:entries.map(item => visit(item,depth + 1))} as Where;
  }
  for (const [field,condition] of Object.entries(input)) {
    if (!allowed.has(field) || !record(condition) || !Object.keys(condition).length) throw new CMSError('VALIDATION_ERROR','Unknown filter field');
    for (const [operator,value] of Object.entries(condition)) {
      if (--remaining < 0) throw new CMSError('VALIDATION_ERROR','Filter exceeds complexity limit');
      if (!['equals','not_equals','contains','in','greater_than','less_than'].includes(operator)) throw new CMSError('VALIDATION_ERROR','Unknown filter operator');
      if (operator === 'contains' ? typeof value !== 'string' || value.length > 200 : operator === 'in' ? !Array.isArray(value) || value.length > 100 || value.some(v => !scalar(v)) : !scalar(value)) throw new CMSError('VALIDATION_ERROR','Invalid filter value');
      if (['greater_than','less_than'].includes(operator) && (typeof value !== 'number' || !Number.isFinite(value))) throw new CMSError('VALIDATION_ERROR','Expected numeric filter');
    }
  }
  return input as Where;
  };
  return visit(input);
}
