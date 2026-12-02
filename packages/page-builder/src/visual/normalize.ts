import {validateBuilderDocument} from '../index.js';
import {parseDocument,createNode} from './document.js';
import type {BuilderDocument,BuilderNode} from './document.js';
export function normalizeVisualDocument(value:unknown):BuilderDocument {
 const parsed=parseDocument(value);if(parsed)return parsed;
 if(value===undefined||value===null)return {schemaVersion:1,root:createNode('section','root')};
 const legacy=validateBuilderDocument(value);const ids=new Set<string>();
 const convert=(node:import('../index.js').BuilderNode):BuilderNode=>{
  ids.add(node.id);const type=node.type==='paragraph'?'text':node.type;
  if(!['section','container','heading','text','image','button'].includes(type))throw Error('This document requires its registered custom editor');
  const next=createNode(type as BuilderNode['type'],node.id);
  if(type==='section'){next.styles.base={padding:`${node.props.padding??24}px`,backgroundColor:String(node.props.background??'#ffffff')};}
  else if(type==='container'){next.styles.base={maxWidth:`${node.props.maxWidth??960}px`,padding:`${node.props.padding??16}px`};}
  else for(const [key,value] of Object.entries(node.props))next.props[key]=String(key==='level'?String(value).replace(/^h/,''):value);
  next.children=node.children.map(convert);return next;
 };
 const nodes=legacy.nodes.map(convert);let rootId='root';while(ids.has(rootId))rootId+='-page';const root=createNode('section',rootId);
 const loose=nodes.filter(node=>node.type!=='section');root.children=nodes.filter(node=>node.type==='section');
 if(loose.length){let sectionId='content';while(ids.has(sectionId))sectionId+='-section';root.children.push({...createNode('section',sectionId),children:loose});}
 const result=parseDocument({schemaVersion:1,root});if(!result)throw Error('Unsupported saved page layout');return result;
}
