import { createStore } from 'zustand/vanilla';
import type { Breakpoint, BuilderDocument } from './document.js';

export type PageContent = { document: BuilderDocument; title: string; description?: string; access?: { audience: 'all' | 'adGroups'; adGroups: string[] } };
const limit = 80;

type EditorState = {
  content: PageContent;
  past: PageContent[];
  future: PageContent[];
  selected: string;
  breakpoint: Breakpoint;
  zoom: number;
  preview: boolean;
  panel: 'Elements' | 'Components';
  apply: (content: PageContent) => void;
  undo: () => void;
  redo: () => void;
};

export function createEditorStore(content: PageContent) {
  return createStore<EditorState>((set) => ({
    content, past: [], future: [], selected: content.document.root.id, breakpoint: 'base', zoom: 0, preview: false, panel: 'Elements',
    apply: (next) => set((state) => JSON.stringify(next) === JSON.stringify(state.content) ? state : ({
      content: next, past: [...state.past.slice(1 - limit), state.content], future: [],
    })),
    undo: () => set((state) => {
      const previous = state.past.at(-1);
      return previous ? { content: previous, past: state.past.slice(0, -1), future: [state.content, ...state.future] } : state;
    }),
    redo: () => set((state) => {
      const next = state.future[0];
      return next ? { content: next, past: [...state.past, state.content], future: state.future.slice(1) } : state;
    }),
  }));
}
