import { useEffect, useId, useRef } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import CharacterCount from '@tiptap/extension-character-count';
import Placeholder from '@tiptap/extension-placeholder';
import '../../styles/rich-text.css';

const ACTIONS = [
  ['Bold', 'bold', 'toggleBold', 'B', 'format-bold'],
  ['Italic', 'italic', 'toggleItalic', 'I', 'format-italic'],
  ['Underline', 'underline', 'toggleUnderline', 'U', 'format-underline'],
  ['Strikethrough', 'strike', 'toggleStrike', 'S', 'format-strike'],
  ['Bullet list', 'bulletList', 'toggleBulletList', '• List'],
  ['Numbered list', 'orderedList', 'toggleOrderedList', '1. List'],
];

export default function RichTextEditor({ value = { text: '', html: '' }, onChange, disabled = false, labelId }) {
  const hintId = useId();
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({ heading: false, codeBlock: false, code: false, blockquote: false, horizontalRule: false, link: false }),
      CharacterCount.configure({ limit: 32767 }),
      Placeholder.configure({ placeholder: 'Add details, notes, or a checklist…' }),
    ],
    content: value.html || '',
    editable: !disabled,
    editorProps: { attributes: { role: 'textbox', ...(labelId ? { 'aria-labelledby': labelId } : { 'aria-label': 'Task description' }), 'aria-multiline': 'true', 'aria-describedby': hintId, class: 'description-editor' } },
    onUpdate: ({ editor: current }) => {
      const text = current.getText();
      onChangeRef.current?.(text.trim() ? { text, html: current.getHTML() } : { text: '', html: '' });
    },
  });

  useEffect(() => { editor?.setEditable(!disabled, false); }, [editor, disabled]);
  useEffect(() => {
    // Reset after saving without replacing the document while the user types.
    if (editor && !value.html && !editor.isEmpty) editor.commands.setContent('', { emitUpdate: false });
  }, [editor, value.html]);

  return (
    <div className={`rich-text-field${disabled ? ' is-disabled' : ''}`}>
      <div className="rich-text-toolbar" role="group" aria-label="Description formatting">
        {ACTIONS.map(([label, mark, command, text, className]) => (
          <button key={command} type="button" className={className || ''} aria-label={label} aria-pressed={editor?.isActive(mark) ?? false} title={label} disabled={disabled || !editor} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus()[command]().run()}>{text}</button>
        ))}
        <span className="editor-toolbar-divider" aria-hidden="true" />
        <button type="button" aria-label="Undo" title="Undo" disabled={disabled || !editor?.can().undo()} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().undo().run()}>↶</button>
        <button type="button" aria-label="Redo" title="Redo" disabled={disabled || !editor?.can().redo()} onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().redo().run()}>↷</button>
      </div>
      <EditorContent editor={editor} />
      <div className="rich-text-hint" id={hintId}>Optional · Format your notes with the toolbar.</div>
    </div>
  );
}
