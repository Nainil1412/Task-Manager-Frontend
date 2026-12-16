import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StatusSelect from './StatusSelect.jsx';

function Example({ disabled = false }) {
  const [value, setValue] = useState('Pending');
  return <><StatusSelect value={value} onChange={setValue} disabled={disabled} /><button>Outside</button></>;
}

describe('status dropdown', () => {
  it('selects a status with the keyboard and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    render(<Example />);
    const trigger = screen.getByRole('combobox', { name: 'Status' });
    await user.tab();
    await user.keyboard('{Enter}{ArrowDown}{Enter}');
    expect(trigger).toHaveTextContent('Completed');
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('closes on Escape or an outside click without changing the status', async () => {
    const user = userEvent.setup();
    render(<Example />);
    const trigger = screen.getByRole('combobox');
    await user.click(trigger);
    await user.keyboard('{ArrowDown}{Escape}');
    expect(trigger).toHaveTextContent('Pending');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Outside' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports Home, End, and letter navigation and closes on Tab', async () => {
    const user = userEvent.setup();
    render(<Example />);
    const trigger = screen.getByRole('combobox');
    await user.click(trigger);
    await user.keyboard('{End}{Enter}');
    expect(trigger).toHaveTextContent('Completed');
    await user.keyboard('{Home}{Enter}');
    expect(trigger).toHaveTextContent('Pending');
    await user.keyboard('c{Enter}');
    expect(trigger).toHaveTextContent('Completed');
    await user.click(trigger);
    await user.tab();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Outside' })).toHaveFocus();
  });

  it('cannot be opened while disabled', async () => {
    const user = userEvent.setup();
    render(<Example disabled />);
    await user.click(screen.getByRole('combobox'));
    expect(screen.getByRole('combobox')).toBeDisabled();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});


it('keeps the menu open and usable when the viewport scrolls', async () => {
  const user = userEvent.setup();
  render(<Example />);
  await user.click(screen.getByRole('combobox'));
  fireEvent.scroll(window);
  expect(screen.getByRole('listbox')).toBeInTheDocument();
  await user.click(screen.getByRole('option', { name: 'Completed' }));
  expect(screen.getByRole('combobox')).toHaveTextContent('Completed');
});
