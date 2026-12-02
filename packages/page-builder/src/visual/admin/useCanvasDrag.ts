'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { BuilderDocument, ElementType } from '../document.js';
import { resolvePlacement, type DropPlacement } from '../placement.js';

type DragItem = { type: ElementType; label: string; movingId?: string; insert: (placement: DropPlacement) => void };
type ActiveDrag = DragItem & { originX: number; originY: number; x: number; y: number; moved: boolean };

/** Pointer capture keeps library insertion and canvas movement consistent, including scrolling. */
export function useCanvasDrag(document: BuilderDocument, stage: RefObject<HTMLElement | null>) {
  const active = useRef<ActiveDrag | null>(null);
  const latest = useRef(document);
  const [drag, setDrag] = useState<{ x: number; y: number; label: string }>();
  const [placement, setPlacement] = useState<DropPlacement>();
  const suppressClick = useRef(false);
  useEffect(() => { latest.current = document; }, [document]);

  const locate = useCallback((x: number, y: number, item: DragItem) => {
    let target = window.document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-builder-scope="editor"] [data-builder-node]');
    while (target) {
      const id = target.dataset.builderNode;
      if (!id) break;
      const rect = target.getBoundingClientRect();
      const edgeSize = Math.min(28, rect.height / 4);
      const edge = y < rect.top + edgeSize ? 'before' : y > rect.bottom - edgeSize ? 'after' : 'inside';
      const found = resolvePlacement(latest.current, id, item.type, edge, item.movingId);
      if (found) return found;
      target = target.parentElement?.closest<HTMLElement>('[data-builder-node]') ?? null;
    }
  }, []);

  const reset = useCallback(() => {
    active.current = null;
    setDrag(undefined);
    setPlacement(undefined);
  }, []);

  const dragging = Boolean(drag);
  useEffect(() => {
    if (!dragging) return;
    let frame = 0;
    const scroll = () => {
      const item = active.current;
      const element = stage.current;
      if (item && element) {
        const rect = element.getBoundingClientRect();
        const speed = (position: number, start: number, end: number) =>
          position < start + 48 ? -12 : position > end - 48 ? 12 : 0;
        element.scrollBy(speed(item.x, rect.left, rect.right), speed(item.y, rect.top, rect.bottom));
        const target = locate(item.x, item.y, item);
        setPlacement((previous) => previous?.parentId === target?.parentId && previous?.index === target?.index &&
          previous?.targetId === target?.targetId && previous?.edge === target?.edge ? previous : target);
        frame = requestAnimationFrame(scroll);
      }
    };
    frame = requestAnimationFrame(scroll);
    const cancel = (event: KeyboardEvent) => { if (event.key === 'Escape') reset(); };
    window.addEventListener('keydown', cancel);
    window.addEventListener('blur', reset);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', cancel);
      window.removeEventListener('blur', reset);
    };
  }, [dragging, stage, locate, reset]);

  function controls(item: DragItem, onClick?: () => void) {
    return {
      onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0) return;
        suppressClick.current = false;
        active.current = { ...item, originX: event.clientX, originY: event.clientY, x: event.clientX, y: event.clientY, moved: false };
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove: (event: ReactPointerEvent<HTMLButtonElement>) => {
        const current = active.current;
        if (!current) return;
        current.x = event.clientX;
        current.y = event.clientY;
        if (Math.hypot(current.x - current.originX, current.y - current.originY) < 5 && !current.moved) return;
        current.moved = true;
        setDrag({ x: current.x, y: current.y, label: current.label });
        setPlacement(locate(current.x, current.y, current));
      },
      onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => {
        const current = active.current;
        const target = current?.moved ? locate(event.clientX, event.clientY, current) : undefined;
        suppressClick.current = current?.moved ?? false;
        reset();
        if (target) current?.insert(target);
      },
      onPointerCancel: reset,
      onClick: () => {
        if (suppressClick.current) { suppressClick.current = false; return; }
        onClick?.();
      },
    };
  }
  return { drag, placement, controls };
}
