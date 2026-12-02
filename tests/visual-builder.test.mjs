import {test} from 'node:test';import assert from 'node:assert/strict';
import {createNode,parseDocument,resolveStyle} from '../packages/page-builder/dist/visual/document.js';
import {insertNode,moveNode,duplicateNode,deleteNode,updateNode} from '../packages/page-builder/dist/visual/tree.js';
import {resolvePlacement} from '../packages/page-builder/dist/visual/placement.js';
import {sanitizeHtml} from '../packages/page-builder/dist/visual/sanitize.js';
import {normalizeVisualDocument} from '../packages/page-builder/dist/visual/normalize.js';
test('visual tree enforces placement, safe edits, duplication, moves and responsive styles',()=>{
 const root=createNode('section','root'),section=createNode('section','section'),heading=createNode('heading','heading');let doc={schemaVersion:1,root};
 assert.equal(insertNode(doc,'root',heading),doc);doc=insertNode(doc,'root',section);doc=insertNode(doc,'section',heading);assert.equal(doc.root.children[0].children.length,1);
 assert.equal(moveNode(doc,'section','heading'),doc);assert.ok(resolvePlacement(doc,'heading','text','after'));
 doc=duplicateNode(doc,'heading');assert.equal(doc.root.children[0].children.length,2);assert.notEqual(doc.root.children[0].children[1].id,'heading');
 const changed=updateNode(doc,'heading',node=>({...node,styles:{base:{width:'80%',padding:'20px 30px'},mobile:{width:'100%'}}}));assert.equal(resolveStyle(changed.root.children[0].children[0],'mobile').width,'100%');
 assert.equal(updateNode(doc,'heading',node=>({...node,styles:{base:{color:'expression(bad)'}}})),doc);
 assert.equal(deleteNode(doc,'root'),doc);assert.equal(deleteNode(doc,'heading').root.children[0].children.length,1);
 assert.equal(parseDocument({...doc,root:{...doc.root,children:[doc.root]}}),null);assert.equal(parseDocument({...doc,schemaVersion:99}),null);
 const safe=sanitizeHtml('<p onclick="bad()"><script>bad()</script><strong>Safe</strong><a href="javascript:bad()">Link</a></p>');assert.ok(safe.includes('<strong>Safe</strong>'));assert.ok(!safe.includes('script'));assert.ok(!safe.includes('onclick'));assert.ok(!safe.includes('javascript'));
 const legacy=normalizeVisualDocument({version:1,nodes:[{id:'old-heading',type:'heading',version:1,props:{text:'Keep this',level:'h2'},children:[]}]});assert.equal(legacy.root.children[0].children[0].props.text,'Keep this');assert.throws(()=>normalizeVisualDocument({broken:true}));
});
