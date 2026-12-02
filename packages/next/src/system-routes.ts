import {CMSError,createRequestContext,getCMS} from '@next-content-cms/core';
import {resolveLocalSession} from '@next-content-cms/core/auth';
import {generateOpenAPI} from '@next-content-cms/core/openapi';
import {requestPasswordReset,resetPassword,securityService} from '@next-content-cms/core/security';
import {mediaService} from '@next-content-cms/core/media';
import type {FieldDefinition,NormalizedConfig,Operation} from '@next-content-cms/core/types';
import {assertOrigin,cookieToken,jsonBody} from './http.js';
function uploadField(config:NormalizedConfig,collectionSlug:string|null,name:string|null){if(!collectionSlug||!name)return undefined;const collection=config.collections.find(item=>item.slug===collectionSlug);const walk=(fields:readonly FieldDefinition[]|undefined):FieldDefinition|undefined=>{for(const field of fields??[]){if(field.name===name)return field;const nested=walk(field.fields);if(nested)return nested;}return undefined;};const field=walk(collection?.fields);return field&&['media','file'].includes(field.type)?field:undefined;}
export async function systemRoute(config:NormalizedConfig,request:Request,path:string,headers:Headers):Promise<Response|null>{
 const recognized=['_system/openapi','_system/docs','_system/preview','_system/audit','_system/keys','_system/auth/recovery','_system/auth/reset','_system/media','_system/globals'];
 if(!recognized.some(prefix=>path===prefix||(['_system/media','_system/keys','_system/globals'].includes(prefix)&&path.startsWith(`${prefix}/`))))return null;
 const reply=(body:unknown,status=200)=>Response.json(body,{status,headers});
 if((path==='_system/auth/recovery'||path==='_system/auth/reset')&&!config.auth.local.enabled)throw new CMSError('FORBIDDEN','Password sign-in is disabled');
 const identity=await resolveLocalSession(config.database,cookieToken(request,config));const context=createRequestContext({identity});
 const admin=()=>{if(!context.capabilities.includes('cms:users'))throw new CMSError('FORBIDDEN','Access denied');};
 const methods=(allowed:string[])=>{if(!allowed.includes(request.method))throw new CMSError('METHOD_NOT_ALLOWED','Method not allowed');};
 if(!['GET','HEAD','OPTIONS'].includes(request.method))assertOrigin(request);
 if(path.startsWith('_system/globals/')){methods(['GET','PATCH']);const slug=path.split('/')[2]??'';const cms=getCMS(config);return reply(request.method==='GET'?await cms.findGlobal({slug,context}):await cms.updateGlobal({slug,context,data:await jsonBody(request)}));}
 if(path==='_system/auth/recovery'){methods(['POST']);if(!config.auth.recovery)throw new CMSError('NOT_FOUND','Recovery is not configured');const body=await jsonBody(request);if(typeof body.email==='string')await requestPasswordReset(config.database,body.email,config.auth.recovery);return reply({message:'If the account exists, a reset link will be sent.'});}
 if(path==='_system/auth/reset'){methods(['POST']);const body=await jsonBody(request);if(typeof body.token!=='string'||typeof body.password!=='string')throw new CMSError('VALIDATION_ERROR','Token and password are required');await resetPassword(config.database,body.token,body.password);return reply({message:'Password updated.'});}
 if(path==='_system/openapi'||path==='_system/docs'){methods(['GET']);admin();return reply(generateOpenAPI(config));}
 if(path==='_system/audit'){methods(['GET']);return reply(await securityService(config.database,context).auditLog(Number(new URL(request.url).searchParams.get('page')??1)));}
 if(path==='_system/preview'){methods(['GET']);const params=new URL(request.url).searchParams;const collection=params.get('collection')??'',id=params.get('id')??'';if(!identity||!await getCMS(config).canAccess({collection,id,context,operation:'update'}))throw new CMSError('FORBIDDEN','Preview denied');return reply(await getCMS(config).findByID({collection,id,context}));}
 if(path==='_system/keys'||path.startsWith('_system/keys/')){methods(['GET','POST','DELETE']);const service=securityService(config.database,context),id=path.split('/')[2];if(request.method==='GET')return reply(await service.keys());if(request.method==='DELETE'&&id){await service.revokeKey(id);return reply({status:'revoked'});}const body=await jsonBody(request);if(typeof body.userId!=='string'||!Array.isArray(body.collections)||!Array.isArray(body.operations))throw new CMSError('VALIDATION_ERROR','User and scopes are required');return reply(await service.createKey({userId:body.userId,collections:body.collections as string[],operations:body.operations as Operation[],...(typeof body.days==='number'?{days:body.days}:{})}),201);}
 if(path==='_system/media'||path.startsWith('_system/media/')){
  const service=mediaService(config,context),parts=path.split('/'),id=parts[2],sizeName=parts[3]==='sizes'?parts[4]:undefined;if(id&&parts[3]==='metadata'&&parts.length===4){methods(['GET']);return reply(await service.describe(id));}methods(id?['GET','DELETE']:['GET','POST']);
  if(id){if(request.method==='DELETE'){await service.remove(id);return reply({status:'deleted'});}const {record,size,bytes}=await service.read(id,sizeName);headers.set('Content-Type',String(size?.mime??record.mime));headers.set('Content-Disposition',`${/^(image|video)\//.test(String(size?.mime??record.mime))?'inline':'attachment'}; filename="${String(record.filename).replace(/[^a-zA-Z0-9._-]/g,'_')}"`);headers.set('Content-Security-Policy',"default-src 'none'; sandbox");return new Response(Buffer.from(bytes),{headers});}
  const params=new URL(request.url).searchParams;if(request.method==='GET')return reply(await service.list(Number(params.get('page')??1)));
  const field=uploadField(config,params.get('collection'),params.get('field')),max=Math.min(config.media?.maxBytes??10*1024*1024,field?.maxSize??Number.MAX_SAFE_INTEGER);const reader=request.body?.getReader();if(!reader)throw new CMSError('VALIDATION_ERROR','File is required');const chunks:Uint8Array[]=[];let length=0;
  try{for(;;){const chunk=await reader.read();if(chunk.done)break;length+=chunk.value.length;if(length>max){await reader.cancel();throw new CMSError('PAYLOAD_TOO_LARGE','File exceeds size limit');}chunks.push(chunk.value);}}finally{reader.releaseLock();}
  return reply(await service.upload(Buffer.concat(chunks),params.get('filename')??'file',params.get('alt')??'',field?{...(field.maxSize!==undefined?{maxSize:field.maxSize}:{}),...(field.type==='media'&&field.imageSizes?{imageSizes:field.imageSizes}:{})}:undefined),201);
 }
 return null;
}
