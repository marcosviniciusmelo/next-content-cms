import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {CMSError} from './errors.js';
import {roleCapabilities} from './access.js';
import {createRequestContext} from './context.js';
import type {DatabaseAdapter,SystemAdapter,LocalAuthAdapter,RequestContext,Operation,RecoveryOptions,JSONValue} from './types.js';
export const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
export function systemStore(database:DatabaseAdapter):SystemAdapter {
 if(!['putSystemRecord','getSystemRecord','listSystemRecords','deleteSystemRecord'].every(key=>typeof Reflect.get(database,key)==='function'))throw new CMSError('DATABASE_UNAVAILABLE','System storage is unavailable');
 return database as DatabaseAdapter&SystemAdapter;
}
const users=(database:DatabaseAdapter)=>database as DatabaseAdapter&LocalAuthAdapter;
function admin(context:RequestContext){if(!context.identity||!context.capabilities.includes('cms:users')||context.apiKey)throw new CMSError('FORBIDDEN','Access denied');}
export async function audit(database:DatabaseAdapter,context:RequestContext,event:string,details:Record<string,JSONValue>={}){
 await systemStore(database).putSystemRecord('audit',`${Date.now()}-${randomUUID()}`,{...details,event,userId:context.identity?.id??null,requestId:context.requestId,at:new Date().toISOString()});
}
export function securityService(database:DatabaseAdapter,context:RequestContext){return {
 async auditLog(page=1){admin(context);if(!Number.isInteger(page)||page<1||page>10000)throw new CMSError('VALIDATION_ERROR','Invalid page');return systemStore(database).listSystemRecords('audit',20,(page-1)*20);},
 async createKey(input:{userId:string;collections:string[];operations:Operation[];days?:number}){
  admin(context);const user=await users(database).findLocalUserByID?.(input.userId);
  if(!user||!input.collections.length||input.collections.length>100||input.collections.some(slug=>!/^[a-z][a-z0-9-]*$/.test(slug))||!input.operations.length||input.operations.some(op=>!['read','create','update','delete','publish'].includes(op)))throw new CMSError('VALIDATION_ERROR','Invalid API key scope');
  const days=input.days??30;if(!Number.isInteger(days)||days<1||days>365)throw new CMSError('VALIDATION_ERROR','Use 1–365 days');
  const token=`ncc_${randomBytes(32).toString('base64url')}`;const expiresAt=new Date(Date.now()+days*86400000);
  await systemStore(database).putSystemRecord('api-keys',digest(token),{userId:user.id,collections:input.collections,operations:input.operations,expiresAt:expiresAt.toISOString()},expiresAt);
  await audit(database,context,'api-key.created',{userId:user.id});return {token,id:digest(token),expiresAt};
 },
 async keys(){admin(context);return systemStore(database).listSystemRecords('api-keys',100,0);},
 async revokeKey(id:string){admin(context);await systemStore(database).deleteSystemRecord('api-keys',id);await audit(database,context,'api-key.revoked',{keyId:id});},
};}
export async function resolveAPIKey(database:DatabaseAdapter,token:string):Promise<RequestContext|null>{
 if(!/^ncc_[a-zA-Z0-9_-]{43}$/.test(token))return null;
 const record=await systemStore(database).getSystemRecord('api-keys',digest(token));if(!record)return null;
 const user=await users(database).findLocalUserByID?.(String(record.userId));if(!user)return null;
 return createRequestContext({identity:{id:user.id,email:user.email,role:user.role,capabilities:roleCapabilities(user.role).filter(cap=>cap!=='cms:users')},apiKey:{collections:record.collections as string[],operations:record.operations as Operation[]}});
}
export async function requestPasswordReset(database:DatabaseAdapter,email:string,options:RecoveryOptions){
 const adapter=users(database);const normalized=email.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized))return;
 const rate=await adapter.consumeLoginRateLimit({key:digest(`recovery:${normalized}`),now:new Date(),limit:3,windowMs:900000});if(!rate.allowed)return;
 const user=await adapter.findLocalUserByEmail(normalized);if(!user)return;
 const token=randomBytes(32).toString('base64url');const url=new URL(options.baseURL);if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw new CMSError('CONFIG_INVALID','Recovery URL requires HTTPS');
 url.hash=`reset=${token}`;
 await systemStore(database).putSystemRecord('password-resets',digest(token),{userId:user.id,credentialHash:digest(user.passwordHash)},new Date(Date.now()+900000));
 await options.sendResetLink(user.email,url.href);
}
export async function resetPassword(database:DatabaseAdapter,token:string,password:string){
 if(!/^[a-zA-Z0-9_-]{43}$/.test(token)||typeof password!=='string'||Array.from(password).length<12||Buffer.byteLength(password)>1024)throw new CMSError('VALIDATION_ERROR','Invalid reset token or password');
 const record=await systemStore(database).getSystemRecord('password-resets',digest(token),true);if(!record)throw new CMSError('VALIDATION_ERROR','Reset token expired or used');
 const adapter=users(database),user=await adapter.findLocalUserByID?.(String(record.userId));
 if(!user||record.credentialHash!==digest(user.passwordHash))throw new CMSError('VALIDATION_ERROR','Reset token expired or used');
 const {hash,Algorithm}=await import('@node-rs/argon2');
 const passwordHash=await hash(password,{algorithm:Algorithm.Argon2id,memoryCost:19456,timeCost:2,parallelism:1,outputLen:32});
 if(!await adapter.resetLocalPassword?.(user.id,passwordHash,user.passwordHash))throw new CMSError('VALIDATION_ERROR','Reset token expired or used');
}
