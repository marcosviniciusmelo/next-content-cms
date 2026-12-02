import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defineConfig,getCMS} from '../packages/core/dist/index.js';
const database={name:'test',connect:async()=>{},ping:async()=>{},close:async()=>{}};
test('configuration validates adapters, unique slugs, reserved names and disjoint static mounts',()=>{
  for(const input of [null,{}, {database:{}},{database,admin:{path:'/admin/'}},{database,api:{prefix:'/admin/api'}},{database,admin:{path:'/../admin'}},{database,collections:[{slug:'posts'},{slug:'posts'}]},{database,collections:[{slug:'_system'}]}]) assert.throws(()=>defineConfig(input));
  const config=defineConfig({database});assert.equal(config.admin.path,'/admin');assert.ok(Object.isFrozen(config));assert.ok(Object.isFrozen(config.collections));
});
test('import/config/runtime creation never opens database, errors are sanitized',async()=>{
  let calls=0;const cms=getCMS(defineConfig({database:{...database,ping:async()=>{calls++;throw Error('secret-uri');}}}));
  assert.equal(calls,0);await assert.rejects(cms.checkDatabase(),e=>e.code==='DATABASE_UNAVAILABLE'&&!e.message.includes('secret-uri'));assert.equal(calls,1);
});
