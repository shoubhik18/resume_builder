'use client';

import React, { useEffect, useRef } from 'react';
import { Compartment, EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { languageExtension, type CodingLanguage } from '@/lib/mockmate/coding/languages';
import { syntaxHints } from '@/lib/mockmate/coding/syntaxHints';

/**
 * The code editor of the coding round.
 *
 * A CodeMirror 6 editor: line numbers, syntax colours, bracket help, indentation, undo, a light theme in the
 * app's colours, a placeholder and soft syntax hints. It is controlled by `value`: typing calls `onChange`,
 * and a different `value` from outside replaces the code without calling `onChange`. Changing `language`
 * swaps the grammar and keeps the code. Ctrl+Enter or Cmd+Enter calls `onRun`.
 */

/** The app's palette: sky is the brand colour, slate the neutral. */
const appTheme = EditorView.theme(
  {
    '&': { height: '100%', fontSize: '13px', backgroundColor: '#ffffff', color: '#0F172A' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, monospace", lineHeight: '1.6' },
    '.cm-content': { caretColor: '#0284C7' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#0284C7' },
    '.cm-gutters': { backgroundColor: '#F8FAFC', color: '#94A3B8', border: 'none', borderRight: '1px solid #E2E8F0' },
    '.cm-activeLine': { backgroundColor: 'rgba(2, 132, 199, 0.05)' },
    '.cm-activeLineGutter': { backgroundColor: '#F1F5F9', color: '#475569' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: '#BAE6FD' },
    '.cm-placeholder': { color: '#94A3B8' },
  },
  { dark: false },
);

export interface CodeEditorProps {
  value: string;
  language: CodingLanguage;
  onChange(value: string): void;
  onRun(): void;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({ value, language, onChange, onRun }) => {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const languageSlot = useRef(new Compartment());
  const replacing = useRef(false);
  // The editor is created once, so it reads the newest callbacks through refs.
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRun);
  onChangeRef.current = onChange;
  onRunRef.current = onRun;

  useEffect(() => {
    const run = () => {
      onRunRef.current();
      return true;
    };
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          appTheme,
          placeholder('Write your solution here'),
          languageSlot.current.of(languageExtension(language)),
          syntaxHints,
          // Ahead of the default keys, where Mod-Enter inserts a blank line.
          Prec.highest(
            keymap.of([
              { key: 'Ctrl-Enter', run },
              { key: 'Cmd-Enter', run },
            ]),
          ),
          EditorView.updateListener.of(update => {
            if (update.docChanged && !replacing.current) {
              onChangeRef.current(update.state.doc.toString());
            }
          }),
        ],
      }),
    });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
    // The editor is created once; later changes arrive through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    view.current?.dispatch({
      effects: languageSlot.current.reconfigure(languageExtension(language)),
    });
  }, [language]);

  useEffect(() => {
    const editor = view.current;
    if (!editor || editor.state.doc.toString() === value) return;
    replacing.current = true;
    try {
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } });
    } finally {
      replacing.current = false;
    }
  }, [value]);

  return <div ref={host} className="h-full" data-language={language} />;
};
