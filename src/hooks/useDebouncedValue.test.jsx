import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDebouncedValue } from './useDebouncedValue.js';

afterEach(() => vi.useRealTimers());

describe('useDebouncedValue', () => {
  it('waits 300ms after the latest change and cancels earlier timers', () => {
    vi.useFakeTimers();
    const { result, rerender, unmount } = renderHook(({ value }) => useDebouncedValue(value), { initialProps: { value: '' } });
    rerender({ value: 're' });
    act(() => vi.advanceTimersByTime(200));
    expect(result.current).toBe('');
    rerender({ value: 'report' });
    act(() => vi.advanceTimersByTime(299));
    expect(result.current).toBe('');
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe('report');
    rerender({ value: 'cancelled' });
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
