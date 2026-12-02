import {test} from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(new URL('../apps/playground/package.json',import.meta.url));
const {createElement}=require('react'),{renderToStaticMarkup}=require('react-dom/server');
import {BuilderRenderer} from '../packages/page-builder/dist/renderer.js';
test('public renderer escapes content and supports a versioned developer component registry',()=>{
 const value={version:1,nodes:[{id:'heading',type:'heading',version:1,props:{text:'<script>bad</script>',level:'h2'},children:[]}]};
 const html=renderToStaticMarkup(createElement(BuilderRenderer,{value}));assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));
 const registry=[{name:'hero',label:'Hero',version:1,props:{title:{type:'text',defaultValue:'Welcome'}}}];
 const custom={version:1,nodes:[{id:'hero',type:'hero',version:1,props:{title:'Custom hero'},children:[]}]};
 const rendered=renderToStaticMarkup(createElement(BuilderRenderer,{value:custom,registry,components:{hero:({title})=>createElement('header',null,title)}}));assert.equal(rendered,'<header>Custom hero</header>');
});
