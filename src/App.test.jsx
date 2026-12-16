import { StrictMode } from 'react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.jsx';

// App tests isolate the editor's value contract; RichTextEditor has its own tests
// and the browser suite exercises the real editing surface.
vi.mock('./components/forms/RichTextEditor.jsx', () => ({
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
    if (method === 'GET') {
      const parsed = new URL(url, 'http://localhost');
      const id = parsed.pathname.split('/').at(-1);
      if (id !== 'tasks') {
        const task = tasks.find(task => task.id === id);
        return task ? response({ ...task }) : response({ error: 'Task not found.' }, 404);
      }
      const status = parsed.searchParams.get('status') || 'All';
      const filtered = tasks.filter(task => status === 'All' || task.status === status);
      const offset = Number(parsed.searchParams.get('cursor') || 0);
      const limit = Number(parsed.searchParams.get('limit') || 15);
      const next = offset + limit;
      return response({
        tasks: filtered.slice(offset, next).map(task => {
          const description = (task.description || '').replace(/\s+/g, ' ').trim();
          const preview = description.length > 220 ? description.slice(0, 220).trimEnd() + '…' : description;
          return { id: task.id, name: task.name, status: task.status, priority: task.priority || 'Medium', dueDate: task.dueDate || null, hasDescription: Boolean(description || task.descriptionHtml), description: description.slice(0, 220) };
        }),
        nextCursor: next < filtered.length ? String(next) : null,
        hasMore: next < filtered.length,
        total: filtered.length,
        counts: { All: tasks.length, Pending: tasks.filter(task => task.status === 'Pending').length,
          Completed: tasks.filter(task => task.status === 'Completed').length },
      });
    }
    if (method === 'POST') {
      const task = { id: 'new', ...body };
      tasks.unshift(task);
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
  it('loads numbered task rows and fetches each status filter from the server', async () => {
    const user = userEvent.setup();
    await ready();
    expect(await screen.findByText(pending.name)).toBeInTheDocument();
    expect(screen.getByText(completed.name)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Pending/ }));
    expect(await screen.findByText(pending.name)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(completed.name)).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /^Completed/ }));
    await waitFor(() => expect(screen.queryByText(pending.name)).not.toBeInTheDocument());
    expect(await screen.findByText(completed.name)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^All/ }));
    await waitFor(() => expect(screen.getByLabelText('Task number 2')).toBeInTheDocument());
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([url, options]) => (!options?.method || options.method === 'GET') && url.includes('?'))).toHaveLength(4);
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
      method: 'POST', body: JSON.stringify({ name: 'New task', description: '', descriptionHtml: '', status: 'Completed', priority: 'Medium', dueDate: null }),
    }));
    expect(screen.getByRole('combobox', { name: 'Status for New task' })).toHaveTextContent('Completed');
  });

  it('changes status in both directions with the row dropdown', async () => {
    const user = userEvent.setup();
    await ready();
    await user.click(screen.getByRole('combobox', { name: `Status for ${pending.name}` }));
    await user.click(screen.getByRole('option', { name: 'Completed' }));
    await waitFor(() => expect(screen.getByRole('combobox', { name: `Status for ${pending.name}` })).toHaveTextContent('Completed'));
    await user.click(screen.getByRole('combobox', { name: `Status for ${pending.name}` }));
    await user.click(screen.getByRole('option', { name: 'Pending' }));
    await waitFor(() => expect(screen.getByRole('combobox', { name: `Status for ${pending.name}` })).toHaveTextContent('Pending'));
  });

  it('deletes a task after the server confirms success', async () => {
    const user = userEvent.setup();
    await ready();
    await user.click(screen.getByRole('button', { name: `Delete ${pending.name}` }));
    await user.click(screen.getByRole('button', { name: 'Delete task', exact: true }));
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
    await user.click(screen.getByRole('button', { name: `Delete ${pending.name}` }));
    fetchMock.mockResolvedValueOnce(response({ error: 'Please try again.' }, 500));
    await user.click(screen.getByRole('button', { name: 'Delete task', exact: true }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please try again.');
    expect(within(screen.getByRole('list')).getByText(pending.name)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete task', exact: true }));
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
    tasks.unshift({ id: 'once', name: 'Only once', status: 'Pending' });
    resolve(response(tasks[0], 201));
    expect(await screen.findByText('Only once')).toBeInTheDocument();
  });

  it('preserves status when a row status request fails', async () => {
    const user = userEvent.setup();
    await ready();
    fetchMock.mockResolvedValueOnce(response({ error: 'Update failed' }, 500));
    await user.click(screen.getByRole('combobox', { name: `Status for ${pending.name}` }));
    await user.click(screen.getByRole('option', { name: 'Completed' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Update failed');
    expect(screen.getByRole('combobox', { name: `Status for ${pending.name}` })).toHaveTextContent('Pending');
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
      body: JSON.stringify({ name: 'Plan review', description: 'Check APIs\nReview UI', descriptionHtml: '<p>  Check APIs\nReview UI  </p>', status: 'Pending', priority: 'Medium', dueDate: null }),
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
  await waitFor(() => expect(container.querySelector('.rich-description strong')).toHaveTextContent('Important'));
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
  await waitFor(() => expect(screen.getByRole('region', { name: 'Full task description' })).toHaveTextContent(description));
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
  expect(await screen.findByText(pending.name)).toBeInTheDocument();
  await user.click(screen.getByRole('combobox', { name: `Status for ${pending.name}` }));
  await user.click(screen.getByRole('option', { name: 'Pending' }));
  await waitFor(() => expect(screen.queryByText(pending.name)).not.toBeInTheDocument());
  await user.click(screen.getByRole('button', { name: /^Pending/ }));
  expect(await screen.findByText(pending.name)).toBeInTheDocument();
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
  await waitFor(() => expect(screen.getByRole('region', { name: 'Full task description' })).toHaveTextContent('Complete description'));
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


describe('server pagination', () => {
  function seedTasks(count = 1000) {
    tasks = Array.from({ length: count }, (_, index) => ({
      id: `task-${count - index}`, name: `Task ${count - index}`,
      status: index % 2 === 0 ? 'Pending' : 'Completed',
      description: `Details for task ${count - index}`,
    }));
  }

  it('loads only 15 of 1000 tasks initially and appends the next 15 with continuous numbering', async () => {
    const user = userEvent.setup();
    seedTasks();
    const { container } = render(<App />);
    await screen.findByText('Task 1000');
    expect(container.querySelectorAll('.task-row')).toHaveLength(15);
    expect(screen.getByLabelText('Task number 15')).toHaveTextContent('15');
    expect(screen.queryByText('Task 985')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^All/ })).toHaveTextContent('1000');
    await user.click(screen.getByRole('button', { name: /Load more/i }));
    await screen.findByText('Task 985');
    expect(container.querySelectorAll('.task-row')).toHaveLength(30);
    expect(screen.getByLabelText('Task number 16')).toHaveTextContent('16');
    expect(screen.getByLabelText('Task number 30')).toHaveTextContent('30');
    const pageRequests = fetchMock.mock.calls.filter(([url]) => url.includes('?'));
    expect(pageRequests).toHaveLength(2);
    expect(new URL(pageRequests[0][0], 'http://localhost').searchParams.get('limit')).toBe('15');
    expect(new URL(pageRequests[1][0], 'http://localhost').searchParams.get('cursor')).toBe('15');
  });

  it('uses server totals when filtering and resets numbering to the first page', async () => {
    const user = userEvent.setup();
    seedTasks();
    const { container } = render(<App />);
    await screen.findByText('Task 1000');
    await user.click(screen.getByRole('button', { name: /Load more/i }));
    await screen.findByText('Task 985');
    await user.click(screen.getByRole('button', { name: /^Completed/ }));
    await screen.findByText('Task 999');
    await waitFor(() => expect(container.querySelectorAll('.task-row')).toHaveLength(15));
    expect(screen.queryByText('Task 1000')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Task number 1')).toHaveTextContent('1');
    expect(screen.queryByLabelText('Task number 16')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Pending/ })).toHaveTextContent('500');
    expect(screen.getByRole('button', { name: /^Completed/ })).toHaveTextContent('500');
    const requestUrl = new URL(fetchMock.mock.calls.at(-1)[0], 'http://localhost');
    expect(requestUrl.searchParams.get('status')).toBe('Completed');
    expect(requestUrl.searchParams.has('cursor')).toBe(false);
  });

  it('preserves loaded rows after a next-page failure and retries that page without duplicates', async () => {
    const user = userEvent.setup();
    seedTasks(31);
    const { container } = render(<App />);
    await screen.findByText('Task 31');
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await user.click(screen.getByRole('button', { name: /Load more/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(container.querySelectorAll('.task-row')).toHaveLength(15);
    expect(screen.getByText('Task 31')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Load more|Retry/i }));
    await screen.findByText('Task 16');
    expect(container.querySelectorAll('.task-row')).toHaveLength(30);
    expect(screen.getAllByText('Task 31')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: /Load more/i }));
    await screen.findByText('Task 1');
    expect(container.querySelectorAll('.task-row')).toHaveLength(31);
    expect(screen.queryByRole('button', { name: /Load more/i })).not.toBeInTheDocument();
  });

  it('fetches the full description only when opening task details', async () => {
    const user = userEvent.setup();
    tasks = [{ ...pending, description: 'Full text '.repeat(100), descriptionHtml: '<p><strong>Full text</strong></p>' }];
    await ready();
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/tasks/one')).toBe(false);
    await user.click(screen.getByRole('button', { name: `View details for ${pending.name}` }));
    await waitFor(() => expect(screen.getByRole('region', { name: 'Full task description' })).toHaveTextContent('Full text'));
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks/one', expect.any(Object));
  });
});

it('keeps task detail failures inside the dialog and retries the full request', async () => {
  const user = userEvent.setup();
  tasks = [{ ...pending, description: 'Recovered full details' }];
  await ready();
  fetchMock.mockResolvedValueOnce(response({ error: 'Details temporarily unavailable' }, 503));
  await user.click(screen.getByRole('button', { name: `View details for ${pending.name}` }));
  const dialog = await screen.findByRole('dialog', { name: pending.name });
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Details temporarily unavailable');
  expect(screen.getByText(pending.name, { selector: '.task-name' })).toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: 'Retry task details' }));
  await waitFor(() => expect(within(dialog).getByRole('region', { name: 'Full task description' })).toHaveTextContent('Recovered full details'));
  expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
});

it('opens details for tasks without a description and shows an explicit empty state', async () => {
  const user = userEvent.setup();
  tasks = [{ ...pending }];
  await ready();
  await user.click(screen.getByRole('button', { name: `View details for ${pending.name}` }));
  expect(await screen.findByText('No description provided.')).toBeInTheDocument();
});

it('asks before creating a duplicate and preserves the draft when changing its title', async () => {
  const user = userEvent.setup();
  await ready();
  await user.type(screen.getByLabelText('Task title'), 'Existing task');
  await user.type(screen.getByLabelText(/Task description/), 'Retain this draft');
  fetchMock.mockResolvedValueOnce(response({ error: 'A task with this title already exists.', code: 'DUPLICATE_TITLE' }, 409));
  await user.click(screen.getByRole('button', { name: 'Add task' }));
  const popup = await screen.findByRole('dialog', { name: 'Task already exists' });
  expect(popup).toHaveTextContent('Existing task');
  await user.click(screen.getByRole('button', { name: 'Change title' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Task title')).toHaveValue('Existing task');
  expect(screen.getByLabelText(/Task description/)).toHaveValue('Retain this draft');
  fetchMock.mockResolvedValueOnce(response({ error: 'A task with this title already exists.', code: 'DUPLICATE_TITLE' }, 409));
  await user.click(screen.getByRole('button', { name: 'Add task' }));
  await screen.findByRole('dialog', { name: 'Task already exists' });
  await user.click(screen.getByRole('button', { name: 'Create with same title' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  const posts = fetchMock.mock.calls.filter(([, options]) => options?.method === 'POST');
  expect(JSON.parse(posts.at(-1)[1].body)).toEqual(expect.objectContaining({ name: 'Existing task', description: 'Retain this draft', allowDuplicate: true }));
});


it('cancels deletion without making a delete request', async () => {
  const user = userEvent.setup();
  await ready();
  await user.click(screen.getByRole('button', { name: `Delete ${pending.name}` }));
  await user.click(screen.getByRole('button', { name: 'Cancel', exact: true }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByText(pending.name)).toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([,options]) => options?.method === 'DELETE')).toBe(false);
});

it('creates a task with its selected priority and due date', async () => {
  const user = userEvent.setup();
  await ready();
  await user.type(screen.getByLabelText('Task title'), 'Urgent review');
  await user.click(screen.getByRole('combobox', { name: 'Priority', exact: true }));
  await user.click(screen.getByRole('option', { name: 'High' }));
  fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2099-12-31' } });
  await user.click(screen.getByRole('button', { name: 'Add task', exact: true }));
  await screen.findByText('Urgent review');
  const call = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST');
  expect(JSON.parse(call[1].body)).toEqual(expect.objectContaining({ priority: 'High', dueDate: '2099-12-31' }));
});
