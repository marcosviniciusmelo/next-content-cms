import assert from 'node:assert/strict';import {createServer} from 'node:http';import {generateKeyPairSync,sign,createHash,randomUUID} from 'node:crypto';
import {MongoMemoryServer} from 'mongodb-memory-server-core';
import {hash} from '@node-rs/argon2';
import {defineConfig,createRequestContext} from '../packages/core/dist/index.js';import {resolveLocalSession} from '../packages/core/dist/auth.js';import {entraAuthentication,linkEntraIdentity} from '../packages/core/dist/oidc.js';import {mongodbAdapter} from '../packages/db-mongodb/dist/index.js';
const mongo=await MongoMemoryServer.create({binary:{version:'8.0.17'},instance:{launchTimeout:60000}}),database=mongodbAdapter({uri:mongo.getUri(),databaseName:'oidc_tests',reuse:false});
const tenant='11111111-1111-1111-1111-111111111111',oid='22222222-2222-2222-2222-222222222222',codes=new Map();
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});const badKey=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey;
const jwk={...publicKey.export({format:'jwk'}),use:'sig',alg:'RS256',kid:'test-key'};
let origin;
const server=createServer(async(req,res)=>{
 res.setHeader('Content-Type','application/json');const url=new URL(req.url,origin);
 if(url.pathname==='/.well-known/openid-configuration'){res.end(JSON.stringify({issuer:origin,authorization_endpoint:`${origin}/authorize`,token_endpoint:`${origin}/token`,jwks_uri:`${origin}/jwks`,response_types_supported:['code'],subject_types_supported:['public'],id_token_signing_alg_values_supported:['RS256'],token_endpoint_auth_methods_supported:['client_secret_post'],code_challenge_methods_supported:['S256']}));return;}
 if(url.pathname==='/jwks'){res.end(JSON.stringify({keys:[jwk]}));return;}
 if(url.pathname==='/token'){
  let raw='';for await(const chunk of req)raw+=chunk;const params=new URLSearchParams(raw),code=params.get('code'),stored=codes.get(code);codes.delete(code);
  if(!stored||params.get('client_secret')!=='private-test-secret'||createHash('sha256').update(params.get('code_verifier')??'').digest('base64url')!==stored.challenge){res.statusCode=400;res.end(JSON.stringify({error:'invalid_grant'}));return;}
  const now=Math.floor(Date.now()/1000),claims={iss:origin,aud:'test-client',sub:'subject',iat:now,exp:now+300,nonce:stored.nonce,tid:tenant,oid,...stored.overrides};
  const payload=[{alg:'RS256',kid:'test-key'},claims].map(item=>Buffer.from(JSON.stringify(item)).toString('base64url')).join('.');
  const jwt=`${payload}.${sign('RSA-SHA256',Buffer.from(payload),stored.badSignature?badKey:privateKey).toString('base64url')}`;
  res.end(JSON.stringify({access_token:'mock-access-token',token_type:'Bearer',expires_in:300,id_token:jwt}));return;
 }
 res.statusCode=404;res.end('{}');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin=`http://127.0.0.1:${server.address().port}`;
const groupEditor='33333333-3333-3333-3333-333333333333',groupAdmin='44444444-4444-4444-4444-444444444444';
const config=defineConfig({database,auth:{microsoftEntra:{enabled:true,tenantId:tenant,clientId:'test-client',clientSecret:'private-test-secret',baseURL:'http://localhost:3000',testIssuer:origin,roleMappings:[{groupId:groupEditor,role:'editor'},{groupId:groupAdmin,role:'administrator'}],groupMappings:[{entraGroupId:groupEditor,cmsGroup:groupEditor},{entraGroupId:groupAdmin,cmsGroup:groupAdmin}]}}});
const context=createRequestContext({identity:{id:'root',email:'root@example.test',role:'root',capabilities:['cms:admin','cms:users']}});
try{
 await database.insertLocalUser({id:'editor',email:'editor@example.test',role:'editor',passwordHash:await hash('private-test-password')});
 await linkEntraIdentity(config,context,{oid,userId:'editor'});await assert.rejects(linkEntraIdentity(config,context,{oid,userId:'root'}),e=>e.code==='FORBIDDEN');
 const provider=entraAuthentication(config);
 async function flow(overrides={},badSignature=false){const start=await provider.start();const code=randomUUID();codes.set(code,{nonce:start.url.searchParams.get('nonce'),challenge:start.url.searchParams.get('code_challenge'),overrides,badSignature});const url=new URL('http://localhost:3000/api/cms/_system/auth/entra/callback');url.searchParams.set('state',start.state);url.searchParams.set('code',code);return {start,url};}
 const valid=await flow();assert.equal((await provider.callback(valid.url,valid.start.state)).identity.id,'editor');
 const groupMapped=await flow({groups:[groupEditor,groupAdmin]});const mapped=await provider.callback(groupMapped.url,groupMapped.start.state);assert.equal(mapped.identity.role,'administrator');assert.deepEqual(mapped.identity.groups,[groupEditor,groupAdmin]);assert.equal((await resolveLocalSession(database,mapped.sessionToken))?.role,'administrator');
 assert.throws(()=>defineConfig({database,auth:{microsoftEntra:{enabled:true,tenantId:tenant,clientId:'test-client',clientSecret:'private-test-secret',baseURL:'http://localhost:3000',roleMappings:[{groupId:groupEditor,role:'root'}]}}}),error=>error.code==='CONFIG_INVALID');
 await assert.rejects(provider.callback(valid.url,valid.start.state),e=>e.code==='AUTH_INVALID_CREDENTIALS');
 for(const overrides of [{nonce:'wrong'},{tid:'wrong'},{aud:'wrong'},{iss:'https://wrong.example'},{exp:0},{oid:'unlinked'}]){const {start,url}=await flow(overrides);await assert.rejects(provider.callback(url,start.state),e=>e.code==='AUTH_INVALID_CREDENTIALS');}
 const invalidSignature=await flow({},true);await assert.rejects(provider.callback(invalidSignature.url,invalidSignature.start.state),e=>e.code==='AUTH_INVALID_CREDENTIALS');
 const wrongState=await flow();await assert.rejects(provider.callback(wrongState.url,'wrong-cookie'),e=>e.code==='AUTH_INVALID_CREDENTIALS');
 console.log('PASS: mocked OIDC discovery, signature/issuer/audience/expiry/nonce/tenant, PKCE, state binding, one-use replay and explicit identity mapping');
}finally{await database.close();await mongo.stop();await new Promise(resolve=>server.close(resolve));}
