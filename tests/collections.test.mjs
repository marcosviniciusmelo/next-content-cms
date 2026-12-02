import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defineCollection,defineConfig} from '../packages/core/dist/index.js';
import {validateWhere} from '../packages/core/dist/collections.js';
const database={name:'test',connect:async()=>{},ping:async()=>{},close:async()=>{}};

test('filters bound total branching and reject non-finite or oversized scalar values',()=>{
 const allowed=new Set(['title']);
 const leaf={title:{equals:'ok'}};
 assert.deepEqual(validateWhere({or:[leaf,leaf]},allowed),{or:[leaf,leaf]});
 const expensive={or:Array.from({length:30},()=>({and:Array.from({length:30},()=>leaf)}))};
 for(const where of [expensive,{title:{equals:NaN}},{title:{not_equals:Infinity}},{title:{in:[1,-Infinity]}},{title:{equals:'x'.repeat(10001)}}])assert.throws(()=>validateWhere(where,allowed),e=>e.code==='VALIDATION_ERROR');
 assert.deepEqual(validateWhere({title:{in:[null,true,42,'ok']}},allowed),{title:{in:[null,true,42,'ok']}});
});
test('collection definitions reject protected names, duplicate fields and unsupported types',()=>{
 for(const fields of [[{name:'id',type:'text'}],[{name:'constructor',type:'json'}],[{name:'title',type:'unknown'}],[{name:'title',type:'text'},{name:'title',type:'text'}],[{name:'type',type:'select'}],[{name:'post',type:'relationship'}]])assert.throws(()=>defineCollection({slug:'posts',fields}),e=>e.code==='CONFIG_INVALID');
});
test('configuration preserves collection field schemas and server access functions',()=>{
 const policy=()=>true;const collection=defineCollection({slug:'posts',access:{read:policy},fields:[{name:'title',type:'text',required:true}]});
 const config=defineConfig({database,collections:[collection]});assert.equal(config.collections[0].access.read,policy);assert.equal(config.collections[0].fields[0].required,true);
});


test('tenant config requires a scalar field and snapshots its options',()=>{
 const fields=[{name:'tenantId',type:'text'}];
 for(const tenant of [null,false,'tenant',{documentField:'missing',identityField:'id'},{documentField:'tenantId',identityField:'invalid'},{documentField:'tenantId',identityField:'groups',bypassAdmin:'yes'}])assert.throws(()=>defineCollection({slug:'scoped',fields,tenant}),e=>e.code==='CONFIG_INVALID');
 const tenant={documentField:'tenantId',identityField:'groups'};const config=defineConfig({database,collections:[{slug:'scoped',fields,tenant}]});tenant.identityField='email';assert.equal(config.collections[0].tenant.identityField,'groups');
});
