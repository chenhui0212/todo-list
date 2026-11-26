import { useEffect, useRef } from 'react';
import { baseKeymap, splitBlock } from 'prosemirror-commands';
import { history, redo, undo } from 'prosemirror-history';
import { keymap } from 'prosemirror-keymap';
import { Fragment, Schema, Slice } from 'prosemirror-model';
import { EditorState } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import 'prosemirror-view/style/prosemirror.css';
import { splitDescription } from './descriptionLines';

const schema = new Schema({
  nodes: {
    doc: { content: 'paragraph+' },
    paragraph: {
      content: 'text*',
      parseDOM: [{ tag: 'p', preserveWhitespace: 'full' }],
      toDOM: () => ['p', 0],
    },
    text: {},
  },
});

function paragraphs(value: string) {
  return splitDescription(value).map((line) => (
    schema.nodes.paragraph.create(null, line ? schema.text(line) : null)
  ));
}

interface DescriptionEditorProps {
  initialValue: string;
  autoFocus: boolean;
  onChange: (description: string) => void;
}

export default function DescriptionEditor({ initialValue, autoFocus, onChange }: DescriptionEditorProps) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current) return;

    const view = new EditorView(host.current, {
      state: EditorState.create({
        doc: schema.nodes.doc.create(null, paragraphs(initialValue)),
        plugins: [
          history(),
          keymap({ 'Shift-Enter': splitBlock, 'Mod-z': undo, 'Mod-Shift-z': redo, 'Mod-y': redo }),
          keymap(baseKeymap),
        ],
      }),
      attributes: (state) => ({
        class: 'description-editor',
        role: 'textbox',
        'aria-label': '描述',
        'aria-multiline': 'true',
        'aria-placeholder': '描述',
        'data-empty': String(state.doc.childCount === 1 && state.doc.firstChild?.content.size === 0),
      }),
      clipboardTextParser: (text) => Slice.maxOpen(Fragment.fromArray(paragraphs(text))),
      clipboardTextSerializer: ({ content }) => content.textBetween(0, content.size, '\n'),
      handleDOMEvents: {
        keydown(_view, event) {
          // Leave Escape to the task form and the browser's input method.
          return event.key === 'Escape';
        },
        paste(view, event) {
          const text = event.clipboardData?.getData('text/plain');
          if (!text || view.composing) return false;

          event.preventDefault();
          view.pasteText(text, event);
          return true;
        },
      },
      dispatchTransaction(transaction) {
        const state = view.state.apply(transaction);
        view.updateState(state);
        if (transaction.docChanged) onChange(state.doc.textBetween(0, state.doc.content.size, '\n'));
      },
    });

    if (autoFocus) view.focus();
    return () => view.destroy();
  }, [autoFocus, initialValue, onChange]);

  return <div className="field" ref={host} />;
}
