import 'server-only';
import { randomUUID } from 'node:crypto';
import { CMSError, getCMS } from '@next-content-cms/core';
import { createRequestContext, loginWithLocalPassword, logoutLocalSession, resolveLocalSession, AuthenticationError } from '@next-content-cms/core/auth';
import type { NormalizedConfig, Where } from '@next-content-cms/core/types';
import {userAdministration} from '@next-content-cms/core/users';
import { assertOrigin, cookieToken, jsonBody, sessionCookieName } from './http.js';
import {systemRoute} from './system-routes.js';
import {resolveAPIKey,audit} from '@next-content-cms/core/security';
import {entraAuthentication} from '@next-content-cms/core/oidc';
export interface RouteContext { params: Promise<{ segments?: string[] }> }
const statuses: Readonly<Record<string,number>> = {VALIDATION_ERROR:400,FORBIDDEN:403,NOT_FOUND:404,CONFLICT:409,PAYLOAD_TOO_LARGE:413,UNSUPPORTED_MEDIA_TYPE:415,AUTH_INVALID_CREDENTIALS:401,AUTH_RATE_LIMITED:429,AUTH_UNAVAILABLE:503,DATABASE_UNAVAILABLE:503,METHOD_NOT_ALLOWED:405};
export function createRESTHandlers(config: NormalizedConfig) {
  const cms = getCMS(config);
  async function handle(request: Request, route: RouteContext): Promise<Response> {
    const segments = (await route.params).segments ?? [], path = segments.join('/');
    const headers = new Headers({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Request-ID':randomUUID()});
    const reply = (data: unknown, status = 200) => request.method === 'HEAD' ? new Response(null,{status,headers}) : Response.json(data,{status,headers});
    function methods(allowed: readonly string[]) {
      headers.set('Allow',[...allowed,'OPTIONS'].join(', '));
      if (!allowed.includes(request.method) && request.method !== 'OPTIONS') throw new CMSError('METHOD_NOT_ALLOWED','Method not allowed');
    }
    const sessionCookie = (value: string, expires: Date) => {
      const secure = new URL(request.url).protocol === 'https:' || process.env.NODE_ENV === 'production';
      headers.append('Set-Cookie',`${sessionCookieName(config)}=${value}; Path=/; HttpOnly; SameSite=Lax; Expires=${expires.toUTCString()}${secure ? '; Secure' : ''}`);
    };
    try {
      if (!path || path === '_system/health') {
        methods(['GET','HEAD']); if (request.method === 'OPTIONS') return new Response(null,{status:204,headers});
        return reply(path ? {status:'ok'} : {service:'next-content-cms',milestone:'foundation'});
      }
      if(path==='_system/auth/entra/start'||path==='_system/auth/entra/callback'){
        methods(['GET']);const provider=entraAuthentication(config);const name=`${sessionCookieName(config)}_oidc`;
        const secure=new URL(request.url).protocol==='https:'||process.env.NODE_ENV==='production';
        try{
          if(path.endsWith('/start')){const result=await provider.start(new URL(request.url).searchParams.get('returnTo')??undefined);headers.append('Set-Cookie',`${name}=${result.state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure?'; Secure':''}`);headers.set('Location',result.url.href);return new Response(null,{status:302,headers});}
          const state=request.headers.get('cookie')?.split(';').map(item=>item.trim()).find(item=>item.startsWith(`${name}=`))?.slice(name.length+1);
          const result=await provider.callback(new URL(request.url),state);sessionCookie(result.sessionToken,result.expiresAt);headers.append('Set-Cookie',`${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure?'; Secure':''}`);headers.set('Location',new URL(result.returnTo,config.auth.microsoftEntra!.baseURL).href);return new Response(null,{status:302,headers});
        }catch{
          // A terminal error prevents automatic sign-in from starting a redirect loop.
          headers.append('Set-Cookie',`${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure?'; Secure':''}`);
          headers.set('Location',`${config.auth.microsoftEntra!.baseURL.replace(/\/$/,'')}${config.admin.path}?ssoError=sign_in_failed`);
          return new Response(null,{status:302,headers});
        }
      }
      if(path==='_system/auth/setup'){
        methods(['POST']);assertOrigin(request);
        const hostname=new URL(request.url).hostname.toLowerCase();
        if(process.env.NODE_ENV==='production'||!['localhost','127.0.0.1','::1'].includes(hostname))throw new CMSError('FORBIDDEN','Initial setup is available only from this local development server');
        if(!config.auth.local.enabled||!config.database.bootstrapRoot)throw new CMSError('FORBIDDEN','Initial setup is unavailable');
        const adapter=config.database as NormalizedConfig['database']&{findLocalUserByID?(id:string):Promise<{id:string}|null>};
        if(await adapter.findLocalUserByID?.('root'))throw new CMSError('CONFLICT','Initial setup is already complete');
        const body=await jsonBody(request);
        if(typeof body.email!=='string'||typeof body.password!=='string'||body.password.length<12||Buffer.byteLength(body.password,'utf8')>1024||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()))throw new CMSError('VALIDATION_ERROR','Enter a valid email and a password with at least 12 characters');
        const {hash,Algorithm}=await import('@node-rs/argon2');
        const created=await config.database.bootstrapRoot({email:body.email.trim().toLowerCase(),passwordHash:await hash(body.password,{algorithm:Algorithm.Argon2id,memoryCost:19456,timeCost:2,parallelism:1,outputLen:32})});
        if(!created)throw new CMSError('CONFLICT','Initial setup is already complete');
        return reply({created:true},201);
      }
      const system=await systemRoute(config,request,path,headers);if(system)return system;
      if (segments[0] === '_system' && segments[1] === 'auth' && segments.length === 3 && ['login','logout','me'].includes(segments[2] ?? '') && (config.auth.local.enabled||config.auth.microsoftEntra?.enabled)) {
        const operation = segments[2]; methods(operation === 'me' ? ['GET','HEAD'] : ['POST']);
        if (request.method === 'OPTIONS') return new Response(null,{status:204,headers});
        if (operation === 'login') {
          if(!config.auth.local.enabled)throw new CMSError('FORBIDDEN','Password sign-in is disabled');
          assertOrigin(request); const body = await jsonBody(request);
          if (typeof body.email !== 'string' || typeof body.password !== 'string') throw new CMSError('AUTH_INVALID_CREDENTIALS','Invalid email or password');
          // Forwarded headers are deliberately ignored without an explicit trusted-proxy contract.
          const login = await loginWithLocalPassword(config.database,{email:body.email,password:body.password,clientAddress:'untrusted-network'});
          sessionCookie(login.sessionToken,login.expiresAt); return reply({user:login.identity});
        }
        if (operation === 'logout') { assertOrigin(request); await logoutLocalSession(config.database,cookieToken(request,config)); sessionCookie('',new Date(0)); return config.auth.microsoftEntra?.enabled?reply({redirect:entraAuthentication(config).logoutURL()}):new Response(null,{status:204,headers}); }
        const identity = await resolveLocalSession(config.database,cookieToken(request,config));
        if (!identity) return reply({user:null},401); return reply({user:identity});
      }
      const collection = config.collections.find(c => c.slug === segments[0]);
      if(segments[0]==='_system'&&segments[1]==='users'&&segments.length<=3&&(config.auth.local.enabled||config.auth.microsoftEntra?.enabled)){
        const id=segments[2];methods(id?['PATCH','DELETE']:['GET','POST']);if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
        if(request.method!=='GET')assertOrigin(request);
        const identity=await resolveLocalSession(config.database,cookieToken(request,config));
        const users=userAdministration(config.database,createRequestContext({identity}));
        if(request.method==='GET'){const params=new URL(request.url).searchParams;return reply(await users.list({page:Number(params.get('page')??1),limit:Number(params.get('limit')??20)}));}
        if(request.method==='DELETE'&&id){await users.delete(id);return new Response(null,{status:204,headers});}
        const body=await jsonBody(request);
        if(id){if(body.role!==undefined){if(typeof body.role!=='string')throw new CMSError('VALIDATION_ERROR','Invalid role');await users.update(id,body.role);}if(body.groups!==undefined)await users.updateGroups(id,body.groups);if(body.role===undefined&&body.groups===undefined)throw new CMSError('VALIDATION_ERROR','Role or groups are required');return new Response(null,{status:204,headers});}
        if(typeof body.email!=='string'||typeof body.password!=='string'||typeof body.role!=='string')throw new CMSError('VALIDATION_ERROR','Email, password and role are required');
        return reply(await users.create({email:body.email,password:body.password,role:body.role,...(body.groups!==undefined?{groups:body.groups}:{})}),201);
      }
      if (!collection || segments.length > 3 || (segments.length === 3 && !['publish','versions','restore'].includes(segments[2]??''))) throw new CMSError('NOT_FOUND','Route not found');
      const id = segments[1]; const publish = segments[2] === 'publish';
      methods(segments[2]==='versions'?['GET','HEAD']:publish||segments[2]==='restore' ? ['POST'] : id ? ['GET','HEAD','PATCH','PUT','DELETE'] : ['GET','HEAD','POST']);
      if (request.method === 'OPTIONS') return new Response(null,{status:204,headers});
      const bearer=request.headers.get('authorization');
      const keyContext=bearer?.startsWith('Bearer ')?await resolveAPIKey(config.database,bearer.slice(7)):null;
      if(bearer&&!keyContext)throw new CMSError('AUTH_INVALID_CREDENTIALS','Invalid API key');
      if (!['GET','HEAD'].includes(request.method)&&!keyContext) assertOrigin(request);
      const identity = !keyContext&&(config.auth.local.enabled||config.auth.microsoftEntra?.enabled) ? await resolveLocalSession(config.database,cookieToken(request,config)) : null;
      const context = createRequestContext({identity:keyContext?.identity??identity,requestId:headers.get('X-Request-ID') ?? randomUUID(),...(keyContext?.apiKey?{apiKey:keyContext.apiKey}:{})});
      const options = {collection:collection.slug,context};
      if(id&&segments[2]==='versions')return reply({docs:await cms.versions({...options,id})});
      if(id&&segments[2]==='restore'){
        const body=await jsonBody(request);
        if(typeof body.revision!=='number'||typeof body.expectedRevision!=='number')throw new CMSError('VALIDATION_ERROR','Revision and expectedRevision are required');
        return reply(await cms.restore({...options,id,revision:body.revision,expectedRevision:body.expectedRevision}));
      }
      if (publish && id) { const expected=request.headers.get('if-match');if(expected&&!/^\d+$/.test(expected))throw new CMSError('VALIDATION_ERROR','Invalid revision');const body = await jsonBody(request); if (body.published !== undefined && typeof body.published !== 'boolean') throw new CMSError('VALIDATION_ERROR','Invalid publication state'); return reply(await cms.publish({...options,id,...(expected?{revision:Number(expected)}:{}),...(body.published === false ? {published:false} : {})})); }
      if (['GET','HEAD'].includes(request.method)) {
        const params = new URL(request.url).searchParams;
        const view={...(params.has('select')?{select:params.get('select')!.split(',')}:{ }),...(params.has('depth')?{depth:Number(params.get('depth'))}:{})};
        if (id) return reply(await cms.findByID({...options,...view,id}));
        let where: Where = {};
        if (params.has('where')) { try { where = JSON.parse(params.get('where') ?? '{}') as Where; } catch { throw new CMSError('VALIDATION_ERROR','Invalid filter JSON'); } }
        return reply(await cms.find({...options,...view,where,limit:Number(params.get('limit') ?? 20),page:Number(params.get('page') ?? 1),sort:params.get('sort') ?? '-updatedAt'}));
      }
      if (request.method === 'DELETE' && id){const expected=request.headers.get('if-match');if(expected&&!/^\d+$/.test(expected))throw new CMSError('VALIDATION_ERROR','Invalid revision');return reply(await cms.delete({...options,id,...(expected?{revision:Number(expected)}:{})}));}
      const body = await jsonBody(request);
      if (!id) return reply(await cms.create({...options,data:body}),201);
      const revisionHeader = request.headers.get('if-match');
      if (revisionHeader && !/^\d+$/.test(revisionHeader)) throw new CMSError('VALIDATION_ERROR','Invalid revision');
      return reply(await cms.update({...options,id,data:body,replace:request.method === 'PUT',...(revisionHeader ? {revision:Number(revisionHeader)} : {})}));
    } catch (error) {
      const known = error instanceof CMSError;
      if (error instanceof AuthenticationError && error.retryAfterSeconds) headers.set('Retry-After',String(error.retryAfterSeconds));
      return reply({error:{code:known ? error.code : 'INTERNAL_ERROR',message:known ? error.message : 'Request failed',requestId:headers.get('X-Request-ID')}},known ? statuses[error.code] ?? 500 : 500);
    }
  }
  return {GET:handle,HEAD:handle,OPTIONS:handle,POST:handle,PUT:handle,PATCH:handle,DELETE:handle};
}
