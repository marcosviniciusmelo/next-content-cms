import { elements, type BuilderDocument, type BuilderNode, type ElementType } from './document.js';

export function nodePath(root: BuilderNode, id: string): BuilderNode[] {
  if (root.id === id) return [root];
  for (const child of root.children) {
    const path = nodePath(child, id);
    if (path.length) return [root, ...path];
  }
  return [];
}

/** The document root hosts sections. Layout containers and content live inside them. */
export function canInsert(document: BuilderDocument, parentId: string, type: ElementType, movingId?: string) {
  const path = nodePath(document.root, parentId);
  const parent = path.at(-1);
  if (!parent || !elements[parent.type].children || path.some(({ id }) => id === movingId)) return false;
  if (parent.id === document.root.id) return type === 'section';
  if (type === 'section') return false;
  return path.slice(1).some(({ type }) => type === 'section');
}

export function insertionParent(document: BuilderDocument, selectedId: string, type: ElementType) {
  return nodePath(document.root, selectedId).reverse().find((node) => canInsert(document, node.id, type));
}

export type DropPlacement = { parentId: string; index: number; targetId: string; edge: 'inside' | 'before' | 'after' };

export function resolvePlacement(
  document: BuilderDocument, targetId: string, type: ElementType,
  edge: DropPlacement['edge'], movingId?: string,
): DropPlacement | undefined {
  const path = nodePath(document.root, targetId);
  const target = path.at(-1);
  const parent = path.at(-2);
  if (!target) return;
  if (edge === 'inside' && canInsert(document, target.id, type, movingId)) {
    return { parentId: target.id, index: target.children.length, targetId, edge };
  }
  if (parent && canInsert(document, parent.id, type, movingId)) {
    return {
      parentId: parent.id, index: parent.children.indexOf(target) + (edge === 'before' ? 0 : 1),
      targetId, edge: edge === 'before' ? 'before' : 'after',
    };
  }
  if (canInsert(document, target.id, type, movingId)) {
    return { parentId: target.id, index: target.children.length, targetId, edge: 'inside' };
  }
}
