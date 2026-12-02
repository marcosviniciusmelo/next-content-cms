import {validateBuilderDocument,defaultRegistry} from './index.js';
import type {BuilderDocument,BuilderNode,BuilderRegistry} from './index.js';

export interface BuilderBinding {nodeId:string;property:string;path:readonly string[]}
// Only already-authorized data belongs in this resolver. It never fetches content.
export function resolveBindings(document:BuilderDocument,bindings:readonly BuilderBinding[],data:unknown,registry:BuilderRegistry=defaultRegistry):BuilderDocument {
 if(bindings.length>500)throw Error('Too many bindings');
 const result=validateBuilderDocument(document,registry);
 const nodes=new Map<string,BuilderNode>();
 const visit=(node:BuilderNode)=>{nodes.set(node.id,node);node.children.forEach(visit);};result.nodes.forEach(visit);
 for(const binding of bindings){
  if(!binding.path.length||binding.path.length>12)throw Error('Invalid binding path');
  let value:unknown=data;
  for(const key of binding.path){
   if(!/^[a-zA-Z0-9_-]{1,100}$/.test(key)||['__proto__','prototype','constructor'].includes(key))throw Error('Unsafe binding path');
   if(!value||typeof value!=='object'||!Object.hasOwn(value,key))throw Error('Missing binding data');
   value=(value as Record<string,unknown>)[key];
  }
  const node=nodes.get(binding.nodeId);if(!node||!Object.hasOwn(node.props,binding.property))throw Error('Unknown binding target');
  if(typeof value!=='string'&&typeof value!=='number')throw Error('Binding requires a scalar');
  node.props[binding.property]=value;
 }
 return validateBuilderDocument(result,registry);
}

export function instantiateTemplate(template:unknown,id:()=>string,registry:BuilderRegistry=defaultRegistry):BuilderDocument {
 const document=validateBuilderDocument(template,registry);
 const visit=(node:BuilderNode)=>{node.id=id();node.children.forEach(visit);};document.nodes.forEach(visit);
 return validateBuilderDocument(document,registry);
}

export interface ComponentMigration {type:string;from:number;to:number;migrate:(props:Readonly<Record<string,string|number>>)=>Record<string,string|number>}
export function migrateBuilderDocument(document:BuilderDocument,migrations:readonly ComponentMigration[],registry:BuilderRegistry=defaultRegistry):BuilderDocument {
 // Migrations receive a clone; final validation applies the current property schema.
 const result=structuredClone(document);let count=0;
 const visit=(node:BuilderNode,depth=0)=>{
  if(++count>500||depth>16)throw Error('Invalid migration tree');
  const target=registry.find(item=>item.name===node.type);if(!target)throw Error('Unknown component');
  for(let steps=0;node.version!==target.version;steps++){
   if(steps>=20)throw Error('Migration chain exceeds limit');
   const migration=migrations.find(item=>item.type===node.type&&item.from===node.version);
   if(!migration||migration.to<=migration.from||migration.to>target.version)throw Error('Missing component migration');
   node.props=migration.migrate(Object.freeze({...node.props}));node.version=migration.to;
  }
  node.children.forEach(child=>visit(child,depth+1));
 };result.nodes.forEach(node=>visit(node));
 return validateBuilderDocument(result,registry);
}
