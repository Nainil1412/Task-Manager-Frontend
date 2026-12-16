import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from '../../services/api.js';
import TaskEditDialog from './TaskEditDialog.jsx';
import DeleteTaskDialog from './DeleteTaskDialog.jsx';
import TaskMetadata from './TaskMetadata.jsx';

vi.mock('../../services/api.js', () => ({ request: vi.fn() }));
vi.mock('../forms/RichTextEditor.jsx', () => ({ default: ({ value, onChange, disabled, labelId }) => <textarea aria-labelledby={labelId} disabled={disabled} value={value.text} onChange={(event) => onChange({ text: event.target.value, html: `<p>${event.target.value}</p>` })} /> }));

const task = { id: 'one', name: 'Original task', description: 'Original notes', descriptionHtml: '<p>Original notes</p>', status: 'Pending', priority: 'Medium', dueDate: null };
beforeEach(() => request.mockReset());

describe('Task edit dialog', () => {
  it('loads full content before editing and saves all supported fields', async () => {
    request.mockResolvedValueOnce(task).mockResolvedValueOnce({ ...task, name: 'Updated task', priority: 'High', dueDate: '2026-12-25' });
    const onSaved = vi.fn();
    render(<TaskEditDialog task={task} onClose={vi.fn()} onSaved={onSaved} />);
    const dialog = screen.getByRole('dialog', { name: 'Edit task' });
    expect(within(dialog).getByRole('status')).toHaveTextContent('Loading task');
    const title = await within(dialog).findByLabelText('Task title');
    expect(title).toHaveValue('Original task');
    expect(within(dialog).getByLabelText('Task description')).toHaveValue('Original notes');
    fireEvent.change(title, { target: { value: 'Updated task' } });
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Priority' }));
    await userEvent.click(within(dialog).getByRole('option', { name: 'High' }));
    fireEvent.change(within(dialog).getByLabelText('Due date'), { target: { value: '2026-12-25' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    const options = request.mock.calls[1][1];
    expect(options.method).toBe('PATCH');
    expect(JSON.parse(options.body)).toMatchObject({ name: 'Updated task', description: 'Original notes', descriptionHtml: '<p>Original notes</p>', status: 'Pending', priority: 'High', dueDate: '2026-12-25' });
  });

  it('requires a title without losing the loaded draft', async () => {
    request.mockResolvedValueOnce(task);
    render(<TaskEditDialog task={task} onClose={vi.fn()} onSaved={vi.fn()} />);
    const title = await screen.findByLabelText('Task title');
    fireEvent.change(title, { target: { value: '   ' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Task title is required');
    expect(title).toHaveFocus();
    expect(screen.getByLabelText('Task description')).toHaveValue('Original notes');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('offers an explicit duplicate-title override inside the same modal', async () => {
    request.mockResolvedValueOnce(task)
      .mockRejectedValueOnce(Object.assign(new Error('Duplicate title'), { status: 409, code: 'DUPLICATE_TITLE' }))
      .mockResolvedValueOnce({ ...task, name: 'Duplicate' });
    const onSaved = vi.fn();
    render(<TaskEditDialog task={task} onClose={vi.fn()} onSaved={onSaved} />);
    const title = await screen.findByLabelText('Task title');
    fireEvent.change(title, { target: { value: 'Duplicate' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    const override = await screen.findByRole('button', { name: 'Save with same title' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Change title' })).toBeEnabled();
    await userEvent.click(override);
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(JSON.parse(request.mock.calls[2][1].body)).toMatchObject({ name: 'Duplicate', allowDuplicate: true });
  });

  it('retries loading and retains edits when saving fails', async () => {
    request.mockRejectedValueOnce(new Error('Details unavailable')).mockResolvedValueOnce(task).mockRejectedValueOnce(new Error('Save unavailable'));
    render(<TaskEditDialog task={task} onClose={vi.fn()} onSaved={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Retry loading task' }));
    const title = await screen.findByLabelText('Task title');
    fireEvent.change(title, { target: { value: 'Keep this draft' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Save unavailable'));
    expect(title).toHaveValue('Keep this draft');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  });
});

describe('Delete task confirmation', () => {
  it('opens safely in StrictMode and lets Cancel preserve the task', async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(<StrictMode><DeleteTaskDialog task={task} onCancel={onCancel} onConfirm={onConfirm} /></StrictMode>);
    const dialog = screen.getByRole('dialog', { name: 'Delete task' });
    expect(dialog).toHaveTextContent('Original task');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('requires confirmation and prevents dismissal while deleting', async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const { rerender } = render(<DeleteTaskDialog task={task} onCancel={onCancel} onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole('button', { name: 'Delete task' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    rerender(<DeleteTaskDialog task={task} busy error="Please retry" onCancel={onCancel} onConfirm={onConfirm} />);
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { bubbles: true, cancelable: true }));
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Please retry');
  });
});

describe('Task metadata', () => {
  it('shows priority and marks past local dates overdue only for pending tasks', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const dueDate = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
    const { rerender } = render(<TaskMetadata task={{ ...task, priority: 'High', dueDate }} />);
    expect(screen.getByText('High priority')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    rerender(<TaskMetadata task={{ ...task, priority: 'Low', dueDate, status: 'Completed' }} />);
    expect(screen.getByText('Low priority')).toBeInTheDocument();
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
  });
});
