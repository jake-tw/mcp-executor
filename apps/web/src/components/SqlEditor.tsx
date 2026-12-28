import { forwardRef, useImperativeHandle, useRef } from 'react';
import CodeMirror, { type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { MySQL, sql } from '@codemirror/lang-sql';
import { keymap } from '@codemirror/view';
import { Prec } from '@codemirror/state';

export interface SqlEditorHandle {
  /** Inserts text at the cursor (falls back to appending). */
  insert(text: string): void;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  onRun?: () => void;
  placeholder?: string;
}

export const SqlEditor = forwardRef<SqlEditorHandle, Props>(function SqlEditor(
  { value, onChange, onRun, placeholder },
  ref,
) {
  const cmRef = useRef<ReactCodeMirrorRef>(null);
  const onRunRef = useRef(onRun);
  onRunRef.current = onRun;

  useImperativeHandle(ref, () => ({
    insert(text: string) {
      const view = cmRef.current?.view;
      if (view) {
        view.dispatch(view.state.replaceSelection(text));
        view.focus();
      } else {
        onChange(value ? `${value} ${text}` : text);
      }
    },
  }));

  return (
    <div className="sql-editor">
      <CodeMirror
        ref={cmRef}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        height="200px"
        extensions={[
          sql({ dialect: MySQL }),
          Prec.highest(
            keymap.of([
              {
                key: 'Mod-Enter',
                run: () => {
                  onRunRef.current?.();
                  return true;
                },
              },
            ]),
          ),
        ]}
      />
    </div>
  );
});
