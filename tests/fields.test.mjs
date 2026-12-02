import {test} from 'node:test';import assert from 'node:assert/strict';
import {validateData,serializeFields} from '../packages/core/dist/collections.js';import {createRequestContext} from '../packages/core/dist/index.js';
test('additional fields validate data and retain nested field access controls',async()=>{
 const fields=[{name:'email',type:'email'},{name:'url',type:'url'},{name:'color',type:'color'},{name:'tags',type:'multiSelect',options:['a','b']},{name:'rich',type:'richText'},{name:'items',type:'array',fields:[{name:'title',type:'text'},{name:'private',type:'text',access:{read:()=>false}}]},{name:'blocks',type:'blocks',blocks:[{slug:'hero',fields:[{name:'title',type:'text',required:true}]}]}];
 const context=createRequestContext(),data=await validateData(fields,{email:'a@example.test',url:'https://example.test',color:'#aabbcc',tags:['a','a'],rich:[{type:'paragraph',children:[{text:'Safe',bold:true}]}],items:[{title:'Title',private:'hidden'}],blocks:[{blockType:'hero',title:'Hero'}]},context,'create');
 assert.deepEqual(data.tags,['a']);const output=await serializeFields(fields,data,context);assert.ok(!('private'in output.items[0]));
 for(const invalid of [{email:'invalid'},{url:'javascript:alert(1)'},{color:'expression()'},{tags:['missing']},{rich:[{type:'script',children:[]}]},{blocks:[{blockType:'missing'}]}])await assert.rejects(validateData(fields,invalid,context,'create'),error=>error.code==='VALIDATION_ERROR');
});

test('changing block type never inherits private or protected values from the old schema',async()=>{
 const fields=[{name:'blocks',type:'blocks',blocks:[{slug:'private',fields:[{name:'value',type:'text',access:{read:()=>false}}]},{slug:'public',fields:[{name:'value',type:'text',readOnly:true,defaultValue:'Public default'}]}]}];
 const result=await validateData(fields,{blocks:[{blockType:'public'}]},createRequestContext(),'update',{blocks:[{blockType:'private',value:'Private value'}]});assert.deepEqual(result.blocks,[{blockType:'public',value:'Public default'}]);
});
