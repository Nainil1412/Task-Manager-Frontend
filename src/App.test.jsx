import { StrictMode } from 'react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.jsx';

// App tests isolate the editor's value contract; RichTextEditor has its own tests
// and the browser suite exercises the real editing surface.
vi.mock('./RichTextEditor.jsx', () => ({
  default: ({ value, onChange, disabled }) => (
    <label>Task description<textarea disabled={disabled} value={value.text} onChange={(event) => {
      const text = event.target.value;
      onChange({ text, html: text ? '<p>' + text + '</p>' : '' });
    }} /></label>
  ),
}));

const pending = { id: 'one', name: 'Prepare submission', status: 'Pending' };
const completed = { id: 'two', name: 'Read requirements', status: 'Completed' };
let tasks;
let fetchMock;
function response(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}
async function ready() {
  render(<App />);
  await waitFor(() => expect(screen.getByLabelText('Task title')).toBeEnabled());
}
beforeEach(() => {
  tasks = [{ ...pending }, { ...completed }];
  fetchMock = vi.fn(async (url, options = {}) => {
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : undefined;
    if (method === 'GET') return response([...tasks]);
    if (method === 'POST') {
      const task = { id: 'new', ...body };
      tasks.push(task);
      return response(task, 201);
    }
    const id = url.split('/').at(-1);
    if (method === 'DELETE') {
      tasks = tasks.filter(task => task.id !== id);
      return response(null, 204);
    }
    const updated = { ...tasks.find(task => task.id === id), ...body };
    tasks = tasks.map(task => task.id === id ? updated : task);
    return response(updated);
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('task interactions', () => {
  it('loads tasks and filters All, Pending, and Completed without extra API calls', async () => {
    const user = userEvent.setup();
    await ready();
    expect(screen.getByText(pending.name)).toBeInTheDocument();
    expect(screen.getByText(completed.name)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Pending/ }));
    expect(screen.getByText(pending.name)).toBeInTheDocument();
    expect(screen.queryByText(completed.name)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Completed/ }));
    expect(screen.queryByText(pending.name)).not.toBeInTheDocument();
    expect(screen.getByText(completed.name)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^All/ }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('adds a trimmed task with the selected status and clears the input', async () => {
    const user = userEvent.setup();
    await ready();
    await user.type(screen.getByLabelText('Task title'), '  New task  ');
    await user.click(screen.getByRole('combobox', { name: 'Status' }));
    await user.click(screen.getByRole('option', { name: 'Completed' }));
    await user.click(screen.getByRole('button', { name: 'Add task' }));
    expect(await screen.findByText('New task')).toBeInTheDocument();
    expect(screen.getByLabelText('Task title')).toHaveValue('');
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ name: 'New task', description: '', descriptionHtml: '', status: 'Completed' }),
    }));
    expect(screen.getByRole('checkbox', { name: 'Mark New task as pending' })).toHaveAttribute('aria-checked', 'true');
  });

  it('toggles both directions and removes completed tasks from the Pending filter', async () => {
    const user = userEvent.setup();
    await ready();
    await user.click(screen.getByRole('checkbox', { name: `Mark ${pending.name} as completed` }));
    expect(await screen.findByRole('checkbox', { name: `Mark ${pending.name} as pending` })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('checkbox', { name: `Mark ${pending.name} as pending` }));
    await screen.findByRole('checkbox', { name: `Mark ${pending.name} as completed` });
    await user.click(screen.getByRole('button', { name: /^Pending/ }));
    await user.click(screen.getByRole('checkbox', { name: `Mark ${pending.name} as completed` }));
    expect(await screen.findByText('No pending tasks.')).toBeInTheDocument();
  });

  it('deletes a task after the server confirms success', async () => {
    const user = userEvent.setup();
    await ready();
    await user.click(screen.getByRole('button', { name: `Delete ${pending.name}` }));
    await waitFor(() => expect(screen.queryByText(pending.name)).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks/one', expect.objectContaining({ method: 'DELETE' }));
    expect(screen.getByText(completed.name)).toBeInTheDocument();
  });

  it('rejects whitespace names without posting and keeps focus on the input', async () => {
    const user = userEvent.setup();
    await ready();
    await user.type(screen.getByLabelText('Task title'), '   ');
    await user.click(screen.getByRole('button', { name: 'Add task' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Task title is required.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Task title')).toHaveFocus();
  });

  it('shows an empty state when no tasks exist', async () => {
    tasks = [];
    await ready();
    expect(screen.getByText('A fresh start.')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('renders HTML-like task names as text instead of executable elements', async () => {
    tasks = [{ ...pending, name: '<img src=x onerror=alert(1)>' }];
    const { container } = render(<App />);
    expect(await screen.findByText(tasks[0].name)).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });
});

describe('failure and concurrency handling', () => {
  it('shows load errors and recovers through Reload tasks', async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load tasks');
    await user.click(screen.getByRole('button', { name: 'Reload tasks' }));
    expect(await screen.findByText(pending.name)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps a task visible if deleting fails and permits retry', async () => {
    const user = userEvent.setup();
    await ready();
    fetchMock.mockResolvedValueOnce(response({ error: 'Please try again.' }, 500));
    await user.click(screen.getByRole('button', { name: `Delete ${pending.name}` }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please try again.');
    expect(screen.getByText(pending.name)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: `Delete ${pending.name}` }));
    await waitFor(() => expect(screen.queryByText(pending.name)).not.toBeInTheDocument());
  });

  it('keeps input on add failure and never inserts a failed task', async () => {
    const user = userEvent.setup();
    await ready();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await user.type(screen.getByLabelText('Task title'), 'Keep my draft');
    await user.click(screen.getByRole('button', { name: 'Add task' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not connect');
    expect(screen.getByLabelText('Task title')).toHaveValue('Keep my draft');
    expect(within(screen.getByRole('list')).queryByText('Keep my draft')).not.toBeInTheDocument();
  });

  it('locks repeated submissions until the pending request finishes', async () => {
    const user = userEvent.setup();
    await ready();
    let resolve;
    fetchMock.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    await user.type(screen.getByLabelText('Task title'), 'Only once');
    const form = screen.getByRole('form', { name: 'Add a task' });
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(screen.getByRole('button', { name: 'Adding…' })).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    resolve(response({ id: 'once', name: 'Only once', status: 'Pending' }, 201));
    expect(await screen.findByText('Only once')).toBeInTheDocument();
  });

  it('preserves status when a toggle request fails', async () => {
    const user = userEvent.setup();
    await ready();
    fetchMock.mockResolvedValueOnce(response({ error: 'Update failed' }, 500));
    await user.click(screen.getByRole('checkbox', { name: `Mark ${pending.name} as completed` }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Update failed');
    expect(screen.getByRole('checkbox', { name: `Mark ${pending.name} as completed` })).toHaveAttribute('aria-checked', 'false');
  });
});

describe('task descriptions', () => {
  it('saves a trimmed title and multiline description and clears both fields', async () => {
    const user = userEvent.setup();
    await ready();
    await user.type(screen.getByLabelText('Task title'), '  Plan review  ');
    await user.type(screen.getByLabelText(/Task description/), '  Check APIs\nReview UI  ');
    await user.click(screen.getByRole('button', { name: 'Add task' }));
    expect(await screen.findByText('Plan review')).toBeInTheDocument();
    expect(screen.getByText(/Check APIs/)).toHaveTextContent('Check APIs Review UI');
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks', expect.objectContaining({
      body: JSON.stringify({ name: 'Plan review', description: 'Check APIs\nReview UI', descriptionHtml: '<p>  Check APIs\nReview UI  </p>', status: 'Pending' }),
    }));
    expect(screen.getByLabelText(/Task description/)).toHaveValue('');
    expect(screen.getByLabelText('Task title')).toHaveValue('');
  });

  it('preserves the description draft after a failed request', async () => {
    const user = userEvent.setup();
    await ready();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await user.type(screen.getByLabelText('Task title'), 'Draft');
    await user.type(screen.getByLabelText(/Task description/), 'Keep these details');
    await user.click(screen.getByRole('button', { name: 'Add task' }));
    await screen.findByRole('alert');
    expect(screen.getByLabelText(/Task description/)).toHaveValue('Keep these details');
  });

  it('renders description markup as text', async () => {
    tasks = [{ ...pending, description: '<script>alert(1)</script>' }];
    const { container } = render(<App />);
    expect(await screen.findByText('<script>alert(1)</script>')).toBeInTheDocument();
    expect(container.querySelector('.task-description script')).toBeNull();
  });
});


it('sanitizes stored rich descriptions before rendering formatting', async () => {
  tasks = [{ ...pending, description: 'Important', descriptionHtml: '<p><strong>Important</strong><img src=x onerror=alert(1)><script>alert(1)</script></p>' }];
  const { container } = render(<App />);
  await screen.findByText('Important');
  await userEvent.click(screen.getByRole('button', { name: `View details for ${pending.name}` }));
  expect(container.querySelector('.rich-description strong')).toHaveTextContent('Important');
  expect(container.querySelector('.rich-description img')).toBeNull();
  expect(container.querySelector('.rich-description script')).toBeNull();
});


it('keeps a maximum-length description compact and opens its full content separately', async () => {
  const user = userEvent.setup();
  const description = 'x'.repeat(32767);
  tasks = [{ ...pending, description }];
  const { container } = render(<App />);
  await screen.findByText(pending.name);
  expect(container.querySelector('.task-preview').textContent.length).toBeLessThanOrEqual(221);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: `View details for ${pending.name}` }));
  expect(screen.getByRole('dialog', { name: pending.name })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Full task description' })).toHaveTextContent(description);
  expect(document.body.style.overflow).toBe('hidden');
  await user.click(screen.getByRole('button', { name: 'Close task details' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(document.body.style.overflow).toBe('');
});

it('updates task status from the row dropdown and moves it between filtered lists', async () => {
  const user = userEvent.setup();
  await ready();
  await user.click(screen.getByRole('button', { name: /^Pending/ }));
  await user.click(screen.getByRole('combobox', { name: `Status for ${pending.name}` }));
  await user.click(screen.getByRole('option', { name: 'Completed' }));
  await waitFor(() => expect(screen.queryByText(pending.name)).not.toBeInTheDocument());
  expect(fetchMock).toHaveBeenCalledWith('/api/tasks/one', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ status: 'Completed' }) }));
  await user.click(screen.getByRole('button', { name: /^Completed/ }));
  expect(screen.getByText(pending.name)).toBeInTheDocument();
  await user.click(screen.getByRole('combobox', { name: `Status for ${pending.name}` }));
  await user.click(screen.getByRole('option', { name: 'Pending' }));
  await waitFor(() => expect(screen.queryByText(pending.name)).not.toBeInTheDocument());
  await user.click(screen.getByRole('button', { name: /^Pending/ }));
  expect(screen.getByText(pending.name)).toBeInTheDocument();
});

it('keeps the previous status when an inline dropdown update fails', async () => {
  const user = userEvent.setup();
  await ready();
  fetchMock.mockResolvedValueOnce(response({ error: 'Status update failed' }, 500));
  await user.click(screen.getByRole('combobox', { name: `Status for ${pending.name}` }));
  await user.click(screen.getByRole('option', { name: 'Completed' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Status update failed');
  expect(screen.getByRole('combobox', { name: `Status for ${pending.name}` })).toHaveTextContent('Pending');
});


it('keeps task details open when StrictMode repeats the modal effect lifecycle', async () => {
  const user = userEvent.setup();
  tasks = [{ ...pending, description: 'Complete description' }];
  render(<StrictMode><App /></StrictMode>);
  await screen.findByText(pending.name);
  const trigger = screen.getByRole('button', { name: `View details for ${pending.name}` });
  await user.click(trigger);
  await waitFor(() => expect(screen.getByRole('dialog', { name: pending.name })).toHaveAttribute('open'));
  expect(screen.getByRole('region', { name: 'Full task description' })).toHaveTextContent('Complete description');
  await user.click(screen.getByRole('button', { name: 'Close task details' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await user.click(trigger);
  expect(screen.getByRole('dialog', { name: pending.name })).toHaveAttribute('open');
});

it('shows a custom inline required error instead of browser validation for an empty title', async () => {
  const user = userEvent.setup();
  await ready();
  expect(screen.getByRole('form', { name: 'Add a task' })).toHaveAttribute('novalidate');
  await user.click(screen.getByRole('button', { name: 'Add task' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Task title is required.');
  const title = screen.getByLabelText('Task title');
  expect(title).toHaveAttribute('aria-invalid', 'true');
  expect(title).toHaveAccessibleDescription('Task title is required.');
  expect(title).toHaveFocus();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await user.type(title, 'Valid title');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(title).toHaveAttribute('aria-invalid', 'false');
});
