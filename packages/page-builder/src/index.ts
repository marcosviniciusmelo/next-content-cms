import type {FieldDefinition} from '@next-content-cms/core/types';
import {parseDocument as parseVisualDocument} from './visual/document.js';
export {parseDocument as parseVisualDocument,createNode as createVisualNode,elements as visualElements} from './visual/document.js';
export interface PropDefinition {type:'text'|'textarea'|'number'|'select'|'url'|'color';label?:string;defaultValue?:string|number;options?:readonly string[]}
export interface BuilderDefinition {name:string;label:string;version:number;children?:boolean;props:Readonly<Record<string,PropDefinition>>}
export interface BuilderNode {id:string;type:string;version:number;props:Record<string,string|number>;children:BuilderNode[]}
export interface BuilderDocument {version:1;nodes:BuilderNode[]}
export type BuilderRegistry=readonly BuilderDefinition[];
export const emptyDocument:BuilderDocument={version:1,nodes:[]};
export function defineBuilderComponent<const T extends BuilderDefinition>(definition:T):T {
 if(!/^[a-z][a-z0-9-]*$/.test(definition.name)||!Number.isSafeInteger(definition.version)||definition.version<1)throw Error('Invalid builder definition');
 return definition;
}
export const defaultRegistry:BuilderRegistry=[
 {name:'section',label:'Section',version:1,children:true,props:{padding:{type:'number',defaultValue:24},background:{type:'color',defaultValue:'#ffffff'}}},
 {name:'container',label:'Container',version:1,children:true,props:{maxWidth:{type:'number',defaultValue:960},padding:{type:'number',defaultValue:16}}},
 {name:'heading',label:'Heading',version:1,props:{text:{type:'text',defaultValue:'Heading'},level:{type:'select',defaultValue:'h2',options:['h1','h2','h3','h4']}}},
 {name:'paragraph',label:'Paragraph',version:1,props:{text:{type:'textarea',defaultValue:'Write something.'}}},
 {name:'button',label:'Button',version:1,props:{text:{type:'text',defaultValue:'Learn more'},href:{type:'url',defaultValue:'/'}}},
 {name:'image',label:'Image',version:1,props:{src:{type:'url',defaultValue:'/placeholder.png'},alt:{type:'text',defaultValue:''}}},
];
export function safeURL(value:string):boolean {return /^https?:\/\/[^\s]+$/i.test(value)||(/^\/(?!\/)/.test(value)&&!/[\\\s]/.test(value))||/^#[a-zA-Z0-9_-]+$/.test(value);}
export function validateBuilderDocument(value:unknown,registry:BuilderRegistry=defaultRegistry):BuilderDocument {
 const object=(item:unknown):item is Record<string,unknown>=>!!item&&typeof item==='object'&&!Array.isArray(item);
 if(!object(value)||value.version!==1||!Array.isArray(value.nodes)||Object.keys(value).some(key=>!['version','nodes'].includes(key)))throw Error('Invalid builder document');
 const definitions=new Map(registry.map(definition=>[definition.name,definition]));
 if(definitions.size!==registry.length)throw Error('Duplicate builder component');
 let remaining=500;const ids=new Set<string>();
 const walk=(input:unknown,depth=0):BuilderNode=>{
  if(--remaining<0||depth>16||!object(input)||typeof input.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(input.id)||ids.has(input.id)||Object.keys(input).some(key=>!['id','type','version','props','children'].includes(key)))throw Error('Invalid builder node');
  ids.add(input.id);const definition=definitions.get(String(input.type));
  if(!definition||input.version!==definition.version||!object(input.props)||!Array.isArray(input.children)||(!definition.children&&input.children.length))throw Error('Unsupported builder component or version');
  const props:Record<string,string|number>={};
  for(const key of Object.keys(input.props))if(!Object.hasOwn(definition.props,key))throw Error('Unknown builder property');
  for(const [key,property] of Object.entries(definition.props)){
   const value=input.props[key]??property.defaultValue;
   if(value===undefined)continue;
   if(property.type==='number'?(typeof value!=='number'||!Number.isFinite(value)||value<0||value>10000):(typeof value!=='string'||value.length>20000))throw Error('Invalid builder property');
   if(property.type==='select'&&!property.options?.includes(String(value)))throw Error('Invalid builder option');
   if(property.type==='url'&&!safeURL(String(value)))throw Error('Unsafe builder URL');
   if(property.type==='color'&&!/^#[a-f0-9]{6}$/i.test(String(value)))throw Error('Invalid builder color');
   props[key]=value as string|number;
  }
  return {id:input.id,type:definition.name,version:definition.version,props,children:input.children.map(node=>walk(node,depth+1))};
 };
 return {version:1,nodes:value.nodes.map(node=>walk(node))};
}
export function builderField(registry:BuilderRegistry=defaultRegistry,name='layout'):FieldDefinition {
 return {name,type:'json',label:'Page Builder',defaultValue:(registry===defaultRegistry?{schemaVersion:1,root:{id:'root',type:'section',props:{},styles:{},children:[]}}:emptyDocument) as unknown as import('@next-content-cms/core/types').JSONValue,admin:{component:'pageBuilder'},validate(value){if(registry===defaultRegistry&&parseVisualDocument(value))return;try{validateBuilderDocument(value,registry);}catch{throw new Error('Invalid page layout');}}};
}

export {resolveBindings,instantiateTemplate,migrateBuilderDocument} from './advanced.js';
export type {BuilderBinding,ComponentMigration} from './advanced.js';
