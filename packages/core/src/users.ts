import {randomUUID} from 'node:crypto';
import {hash,Algorithm} from '@node-rs/argon2';
import {CMSError} from './errors.js';
import type {CMSRole,DatabaseAdapter,RequestContext,UserAdministrationAdapter} from './types.js';
const roles=['administrator','editor','viewer'] as const;
function store(database:DatabaseAdapter,context:RequestContext):UserAdministrationAdapter{
 if(!context.identity||!context.capabilities.includes('cms:users'))throw new CMSError('FORBIDDEN','Access denied');
 if(!['listLocalUsers','insertLocalUser','changeLocalUserRole','deleteLocalUser'].every(key=>typeof Reflect.get(database,key)==='function'))throw new CMSError('DATABASE_UNAVAILABLE','User storage is unavailable');
 return database as DatabaseAdapter & UserAdministrationAdapter;
}
export function userAdministration(database:DatabaseAdapter,context:RequestContext){
 return {
  async list(options:{page?:number;limit?:number}={}){const adapter=store(database,context);const page=options.page??1,limit=options.limit??20;if(!Number.isInteger(page)||page<1||page>10_000||!Number.isInteger(limit)||limit<1||limit>100)throw new CMSError('VALIDATION_ERROR','Invalid pagination');return {...await adapter.listLocalUsers({limit,offset:(page-1)*limit}),page,limit};},
  async create(input:{email:string;password:string;role:string;groups?:unknown}){
   const adapter=store(database,context);
   if(typeof input.email!=='string'||input.email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()))throw new CMSError('VALIDATION_ERROR','Enter a valid email');
   if(typeof input.password!=='string'||Array.from(input.password).length<12||Buffer.byteLength(input.password,'utf8')>1024)throw new CMSError('VALIDATION_ERROR','Use a password with 12+ characters');
   if(!roles.includes(input.role as typeof roles[number]))throw new CMSError('VALIDATION_ERROR','Invalid role');
   const passwordHash=await hash(input.password,{algorithm:Algorithm.Argon2id,memoryCost:19456,timeCost:2,parallelism:1,outputLen:32});
   const groups=validateGroups(input.groups);const user={id:randomUUID(),email:input.email.trim().toLowerCase(),role:input.role as CMSRole,passwordHash,...(groups.length?{groups}:{})};
   await adapter.insertLocalUser(user);return {id:user.id,email:user.email,role:user.role};
  },
  async update(id:string,role:string){const adapter=store(database,context);if(id==='root'||id===context.identity?.id)throw new CMSError('FORBIDDEN','This user is protected');if(!roles.includes(role as typeof roles[number]))throw new CMSError('VALIDATION_ERROR','Invalid role');if(!await adapter.changeLocalUserRole(id,role as Exclude<CMSRole,'root'>))throw new CMSError('NOT_FOUND','User not found');},
  async updateGroups(id:string,groups:unknown){const adapter=store(database,context);if(id==='root'||id===context.identity?.id)throw new CMSError('FORBIDDEN','This user is protected');if(!adapter.changeLocalUserGroups)throw new CMSError('DATABASE_UNAVAILABLE','Group storage is unavailable');if(!await adapter.changeLocalUserGroups(id,validateGroups(groups)))throw new CMSError('NOT_FOUND','User not found');},
  async delete(id:string){const adapter=store(database,context);if(id==='root'||id===context.identity?.id)throw new CMSError('FORBIDDEN','This user is protected');if(!await adapter.deleteLocalUser(id))throw new CMSError('NOT_FOUND','User not found');},
 };
}
function validateGroups(input:unknown):string[]{if(input===undefined)return [];if(!Array.isArray(input)||input.length>100||input.some(group=>typeof group!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(group)))throw new CMSError('VALIDATION_ERROR','Groups must be up to 100 unique identifiers');return [...new Set(input)];}
