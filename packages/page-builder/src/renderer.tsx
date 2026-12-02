import {createElement,Fragment} from 'react';
import type {ComponentType,ReactNode} from 'react';
import {validateBuilderDocument,defaultRegistry} from './index.js';
import type {BuilderNode,BuilderRegistry} from './index.js';
import {parseDocument} from './visual/document.js';
import {DocumentRenderer} from './visual/renderer.js';
export type BuilderComponents=Readonly<Record<string,ComponentType<Record<string,unknown>&{children?:ReactNode}>>>;
export function renderNode(node:BuilderNode,children:ReactNode,components:BuilderComponents={}):ReactNode {
 const Custom=components[node.type];if(Custom)return <Custom {...node.props}>{children}</Custom>;
 const p=node.props;
 switch(node.type){
  case 'section':return <section style={{padding:Number(p.padding),background:String(p.background)}}>{children}</section>;
  case 'container':return <div style={{maxWidth:Number(p.maxWidth),padding:Number(p.padding),marginInline:'auto'}}>{children}</div>;
  case 'heading':return createElement(String(p.level),{},String(p.text??''));
  case 'paragraph':return <p style={{whiteSpace:'pre-wrap'}}>{String(p.text??'')}</p>;
  case 'button':return <a href={String(p.href)} style={{display:'inline-block',padding:'10px 16px',background:'#171717',color:'#fff',borderRadius:4}}>{String(p.text??'')}</a>;
  case 'image':return <img src={String(p.src)} alt={String(p.alt??'')} style={{maxWidth:'100%',height:'auto'}}/>;
  default:return null;
 }
}
export function BuilderRenderer({value,registry=defaultRegistry,components={}}:{value:unknown;registry?:BuilderRegistry;components?:BuilderComponents}) {
 const visual=parseDocument(value);if(visual)return <DocumentRenderer document={visual}/>;
 const document=validateBuilderDocument(value,registry);
 const render=(node:BuilderNode):ReactNode=><Fragment key={node.id}>{renderNode(node,node.children.map(render),components)}</Fragment>;
 return <>{document.nodes.map(render)}</>;
}
