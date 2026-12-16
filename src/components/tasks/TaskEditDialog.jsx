import { useEffect, useId, useRef, useState } from 'react';
import { request } from '../../services/api.js';
import RichTextEditor from '../forms/RichTextEditor.jsx';
import StatusSelect from '../forms/StatusSelect.jsx';
import './task-enhancements.css';

export default function TaskEditDialog({ task, onClose, onSaved, returnFocusRef }) {
  const dialog = useRef(null);
  const titleInput = useRef(null);
  const locked = useRef(false);
  const saveController = useRef(null);
  const titleId = useId();
  const fieldId = useId();
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [titleError, setTitleError] = useState('');
  const [duplicate, setDuplicate] = useState(false);
  const [revision, setRevision] = useState(0);
  const [name, setName] = useState('');
  const [description, setDescription] = useState({ text: '', html: '' });
  const [status, setStatus] = useState('Pending');
  const [priority, setPriority] = useState('Medium');
  const [dueDate, setDueDate] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    request(`/${encodeURIComponent(task.id)}`, { signal: controller.signal })
      .then((full) => {
        if (controller.signal.aborted) return;
        setLoaded(true);
        setName(full.name);
        const plainHtml = (full.description || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('\n', '<br>');
        setDescription({ text: full.description || '', html: full.descriptionHtml || (plainHtml ? `<p>${plainHtml}</p>` : '') });
        setStatus(full.status);
        setPriority(full.priority || 'Medium');
        setDueDate(full.dueDate || '');
      })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message || 'Could not load task.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [task.id, revision]);

  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    if (!element.open) element.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      saveController.current?.abort();
      element.close();
      document.body.style.overflow = previousOverflow;
      returnFocusRef?.current?.focus();
    };
  }, [returnFocusRef]);

  async function save(allowDuplicate = false) {
    if (locked.current || loading) return;
    if (!name.trim() || name.trim().length > 200) {
      setTitleError(!name.trim() ? 'Task title is required.' : 'Task title is too long.');
      titleInput.current?.focus();
      return;
    }
    if (description.text.trim().length > 32767) {
      setError('Description is too long. Please shorten it.');
      return;
    }
    locked.current = true;
    setSaving(true);
    setTitleError('');
    setError('');
    const controller = new AbortController();
    saveController.current = controller;
    try {
      const updated = await request(`/${encodeURIComponent(task.id)}`, {
        method: 'PATCH', signal: controller.signal,
        body: JSON.stringify({ name: name.trim(), description: description.text.trim(), descriptionHtml: description.text.trim() ? description.html : '', status, priority, dueDate: dueDate || null, ...(allowDuplicate ? { allowDuplicate: true } : {}) }),
      });
      if (!controller.signal.aborted) onSaved(updated);
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure.status === 409 && failure.code === 'DUPLICATE_TITLE') setDuplicate(true);
      else setError(failure.message || 'Could not save changes. Please try again.');
    } finally {
      locked.current = false;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  function dismiss() { if (!locked.current) onClose(); }

  return (
    <dialog ref={dialog} className="task-dialog task-edit-dialog" aria-labelledby={titleId}
      onClose={(event) => { if (!event.currentTarget.open && !locked.current) onClose(); }}
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}>
      <header className="task-dialog-header"><div><p className="task-dialog-eyebrow">Make it your own</p><h2 id={titleId}>Edit task</h2></div><button className="dialog-close" type="button" aria-label="Close edit task" disabled={saving} onClick={dismiss}>×</button></header>
      {loading ? <div className="task-dialog-body"><p role="status">Loading task…</p></div> : !loaded && error ? <div className="task-dialog-body" role="alert"><p>{error}</p><button type="button" className="details-retry" onClick={() => setRevision((current) => current + 1)}>Retry loading task</button></div> : (
        <form className="task-edit-form" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <div className="task-dialog-body">
            <label htmlFor={`${fieldId}-name`}>Task title</label>
            <input ref={titleInput} id={`${fieldId}-name`} value={name} onChange={(event) => { setName(event.target.value); setTitleError(''); setDuplicate(false); }} maxLength={200} disabled={saving} aria-invalid={Boolean(titleError)} aria-describedby={titleError ? `${fieldId}-error` : undefined} autoComplete="off" />
            {titleError && <p className="edit-field-error" id={`${fieldId}-error`} role="alert">{titleError}</p>}
            <label id={`${fieldId}-description`}>Task description</label>
            <RichTextEditor value={description} onChange={setDescription} disabled={saving} labelId={`${fieldId}-description`} />
            <div className="edit-metadata-grid">
              <StatusSelect value={status} onChange={setStatus} disabled={saving} label="Status" />
              <StatusSelect value={priority} onChange={setPriority} disabled={saving} label="Priority" options={['Low', 'Medium', 'High']} />
              <div><label htmlFor={`${fieldId}-due`}>Due date</label><input id={`${fieldId}-due`} type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} disabled={saving} /></div>
            </div>
            {error && <p className="edit-field-error" role="alert">{error}</p>}
            {duplicate && <div className="edit-duplicate" role="alert"><p>A task with this title already exists. Save it anyway or choose another title.</p><div><button type="button" disabled={saving} onClick={() => void save(true)}>Save with same title</button><button type="button" disabled={saving} onClick={() => { setDuplicate(false); titleInput.current?.focus(); }}>Change title</button></div></div>}
          </div>
          <footer className="task-dialog-footer"><button className="dialog-secondary" type="button" disabled={saving} onClick={dismiss}>Cancel</button><button type="submit" disabled={saving || duplicate}>{saving ? 'Saving…' : 'Save changes'}</button></footer>
        </form>
      )}
    </dialog>
  );
}
