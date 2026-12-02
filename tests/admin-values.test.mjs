import {test} from 'node:test';import assert from 'node:assert/strict';import {writableValues} from '../packages/admin/dist/values.js';
test('form writes omit protected descendants without deleting client state or scalar values',()=>{
 const children=[{name:'locked',type:'text',readOnly:true},{name:'enabled',type:'boolean'}];
 const fields=[{name:'secret',type:'text',readOnly:true},{name:'settings',type:'tabs',fields:children},{name:'rows',type:'array',fields:children},{name:'blocks',type:'blocks',blocks:[{slug:'hero',fields:children}]}];
 const input={secret:'keep',settings:{locked:'keep',enabled:false},rows:[{locked:'keep',enabled:false}],blocks:[{blockType:'hero',locked:'keep',enabled:false}]};
 const before=structuredClone(input);assert.deepEqual(writableValues(fields,input),{settings:{enabled:false},rows:[{enabled:false}],blocks:[{blockType:'hero',enabled:false}]});assert.deepEqual(input,before);
});
