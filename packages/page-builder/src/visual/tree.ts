import { createNode, elements, parseDocument, type BuilderDocument, type BuilderNode } from './document.js';
import { canInsert } from './placement.js';

export function findNode(node: BuilderNode, id: string): BuilderNode | undefined {
  if (node.id === id) return node;
  for (const child of node.children) {
    const found = findNode(child, id);
    if (found) return found;
  }
}

function rewrite(node: BuilderNode, id: string, update: (node: BuilderNode) => BuilderNode): BuilderNode {
  if (node.id === id) return update(node);
  return { ...node, children: node.children.map((child) => rewrite(child, id, update)) };
}

export function updateNode(document: BuilderDocument, id: string, update: (node: BuilderNode) => BuilderNode) {
  if (!findNode(document.root, id)) return document;
  return parseDocument({ ...document, root: rewrite(document.root, id, update) }) ?? document;
}

export function insertNode(document: BuilderDocument, parent: string, node: BuilderNode, index?: number) {
  if (!canInsert(document, parent, node.type)) return document;
  return updateNode(document, parent, (target) => {
    if (!elements[target.type].children) return target;
    const children = [...target.children];
    children.splice(index ?? children.length, 0, node);
    return { ...target, children };
  });
}

export function deleteNode(document: BuilderDocument, id: string): BuilderDocument {
  if (id === document.root.id || !findNode(document.root, id)) return document;
  function remove(node: BuilderNode): BuilderNode {
    return { ...node, children: node.children.filter((child) => child.id !== id).map(remove) };
  }
  return { ...document, root: remove(document.root) };
}

export function moveNode(document: BuilderDocument, id: string, parent: string, index?: number) {
  const node = findNode(document.root, id);
  const target = findNode(document.root, parent);
  if (!node || !target || id === document.root.id || findNode(node, parent) || !canInsert(document, parent, node.type, id)) return document;
  const removed = deleteNode(document, id);
  const inserted = insertNode(removed, parent, node, index);
  return inserted === removed ? document : inserted;
}

export function duplicateNode(document: BuilderDocument, id: string) {
  function clone(node: BuilderNode): BuilderNode {
    return { ...node, id: createNode(node.type).id, children: node.children.map(clone) };
  }
  function parentOf(node: BuilderNode): BuilderNode | undefined {
    if (node.children.some((child) => child.id === id)) return node;
    for (const child of node.children) {
      const parent = parentOf(child);
      if (parent) return parent;
    }
  }
  const parent = parentOf(document.root);
  const node = findNode(document.root, id);
  return node && parent ? insertNode(document, parent.id, clone(node), parent.children.indexOf(node) + 1) : document;
}
