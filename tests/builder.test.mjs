import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateBuilderDocument,defineBuilderComponent,resolveBindings,instantiateTemplate,migrateBuilderDocument} from '../packages/page-builder/dist/index.js';
const heading={id:'h',type:'heading',version:1,props:{text:'Hello',level:'h1'},children:[]};
test('builder validates versioned nested trees, props, identifiers and safe URLs',()=>{
 const valid={version:1,nodes:[{id:'s',type:'section',version:1,props:{padding:20},children:[heading]}]};
 assert.equal(validateBuilderDocument(valid).nodes[0].children[0].props.text,'Hello');
 for(const nodes of [[heading,heading],[{...heading,version:99}],[{...heading,props:{text:'x',onClick:'alert()'}}],[{...heading,children:[heading]}],[{id:'b',type:'button',version:1,props:{href:'javascript:alert(1)'},children:[]}],[{...heading,type:'script'}]])assert.throws(()=>validateBuilderDocument({version:1,nodes}));
 assert.throws(()=>validateBuilderDocument({version:2,nodes:[]}));
 assert.throws(()=>defineBuilderComponent({name:'bad/name',version:1,label:'Bad',props:{}}));
});

test('templates isolate identifiers and bindings validate authorized scalar data',()=>{
 const source={version:1,nodes:[heading]};
 assert.equal(instantiateTemplate(source,()=> 'copy').nodes[0].id,'copy');
 assert.equal(source.nodes[0].id,'h');
 const binding={nodeId:'h',property:'text',path:['page','title']};
 assert.equal(resolveBindings(source,[binding],{page:{title:'Bound'}}).nodes[0].props.text,'Bound');
 assert.equal(source.nodes[0].props.text,'Hello');
 assert.throws(()=>resolveBindings(source,[{...binding,path:['constructor']}],{}));
 assert.throws(()=>resolveBindings(source,[{...binding,property:'level'}],{page:{title:'script'}}));
 assert.throws(()=>resolveBindings(source,[binding],{page:{title:{secret:true}}}));
});

test('component migration requires explicit steps and validates resulting properties',()=>{
 const registry=[defineBuilderComponent({name:'heading',label:'Heading',version:2,props:{text:{type:'text'}}})];
 const source={version:1,nodes:[heading]};
 const migration={type:'heading',from:1,to:2,migrate:props=>({text:props.text})};
 assert.equal(migrateBuilderDocument(source,[migration],registry).nodes[0].version,2);
 assert.equal(source.nodes[0].version,1);
 assert.throws(()=>migrateBuilderDocument(source,[],registry));
 assert.throws(()=>migrateBuilderDocument(source,[{...migration,migrate:()=>({script:'bad'})}],registry));
});
