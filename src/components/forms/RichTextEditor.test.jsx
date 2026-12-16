import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import RichTextEditor from './RichTextEditor.jsx';

beforeAll(() => {
  // jsdom does not implement the browser's caret geometry APIs used by ProseMirror.
  if (!Range.prototype.getClientRects) Range.prototype.getClientRects = () => [];
  if (!Range.prototype.getBoundingClientRect) Range.prototype.getBoundingClientRect = () => ({ top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0 });
});

const filled = { text: 'Project details', html: '<p>Project details</p>' };

describe('RichTextEditor', () => {
  it('renders an accessible multiline editor and formatting controls without a visible limit', async () => {
    render(<RichTextEditor value={filled} onChange={vi.fn()} />);
    const textbox = await screen.findByRole('textbox', { name: 'Task description' });
    expect(textbox).toHaveAttribute('aria-multiline', 'true');
    expect(textbox).toHaveAttribute('contenteditable', 'true');
    expect(textbox).toHaveTextContent('Project details');
    for (const label of ['Bold', 'Italic', 'Underline', 'Strikethrough', 'Bullet list', 'Numbered list', 'Undo', 'Redo']) {
      expect(screen.getByRole('button', { name: label })).toHaveAttribute('type', 'button');
    }
    expect(screen.queryByText(/32767|2000/)).not.toBeInTheDocument();
  });

  it('disables editing and all toolbar actions while the form is busy', async () => {
    const { rerender } = render(<RichTextEditor value={filled} onChange={vi.fn()} disabled />);
    const textbox = await screen.findByRole('textbox', { name: 'Task description' });
    expect(textbox).toHaveAttribute('contenteditable', 'false');
    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled();
    rerender(<RichTextEditor value={filled} onChange={vi.fn()} disabled={false} />);
    await waitFor(() => expect(textbox).toHaveAttribute('contenteditable', 'true'));
    expect(screen.getByRole('button', { name: 'Bold' })).toBeEnabled();
  });

  it('clears the editor when the parent resets a successfully saved form', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<RichTextEditor value={filled} onChange={onChange} />);
    const textbox = await screen.findByRole('textbox', { name: 'Task description' });
    rerender(<RichTextEditor value={{ text: '', html: '' }} onChange={onChange} />);
    await waitFor(() => expect(textbox).toHaveTextContent(''));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('toggles formatting without submitting a surrounding form', async () => {
    const submit = vi.fn((event) => event.preventDefault());
    render(<form onSubmit={submit}><RichTextEditor value={filled} onChange={vi.fn()} /></form>);
    await screen.findByRole('textbox', { name: 'Task description' });
    const bold = screen.getByRole('button', { name: 'Bold' });
    expect(bold).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(bold);
    await waitFor(() => expect(bold).toHaveAttribute('aria-pressed', 'true'));
    fireEvent.click(bold);
    await waitFor(() => expect(bold).toHaveAttribute('aria-pressed', 'false'));
    expect(submit).not.toHaveBeenCalled();
  });

  it('uses only supported rich text elements when importing initial content', async () => {
    render(<RichTextEditor value={{ text: 'Details', html: '<p><a href="javascript:alert(1)">Details</a><img src="x" onerror="alert(1)"></p>' }} onChange={vi.fn()} />);
    const textbox = await screen.findByRole('textbox', { name: 'Task description' });
    expect(textbox).toHaveTextContent('Details');
    expect(textbox.querySelector('a')).toBeNull();
    expect(textbox.querySelector('img')).toBeNull();
    expect(textbox.querySelector('[onerror]')).toBeNull();
  });
});
