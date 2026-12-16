import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from '../services/api.js';
import { useTasks } from './useTasks.js';

vi.mock('../services/api.js', () => ({ request: vi.fn() }));

const task = (id, status = 'Pending') => ({ id, name: `Task ${id}`, status, description: '', hasDescription: false });
const page = (tasks, nextCursor = null, counts = { All: tasks.length, Pending: tasks.length, Completed: 0 }) => ({ tasks, nextCursor, hasMore: nextCursor !== null, total: counts.All, counts });
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((success, failure) => { resolve = success; reject = failure; });
  return { promise, resolve, reject };
};

beforeEach(() => request.mockReset());

describe('useTasks pagination', () => {
  it('requests only the first 15 server-filtered summaries and exposes metadata', async () => {
    request.mockResolvedValueOnce(page([task('1')], 'next cursor', { All: 28, Pending: 23, Completed: 5 }));
    const { result } = renderHook(() => useTasks('Pending'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(request).toHaveBeenCalledWith('?limit=15&status=Pending', { signal: expect.any(AbortSignal) });
    expect(result.current.tasks).toEqual([task('1')]);
    expect(result.current.counts).toEqual({ All: 28, Pending: 23, Completed: 5 });
    expect(result.current.total).toBe(28);
    expect(result.current.hasMore).toBe(true);
  });

  it('serializes concurrent load-more triggers and deduplicates overlapping pages', async () => {
    const next = deferred();
    request.mockResolvedValueOnce(page([task('1')], 'cursor +/='));
    request.mockReturnValueOnce(next.promise);
    const { result } = renderHook(() => useTasks('All'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => { void result.current.loadMore(); void result.current.loadMore(); });
    expect(request).toHaveBeenCalledTimes(2);
    expect(result.current.loadingMore).toBe(true);
    expect(request.mock.calls[1][0]).toBe('?limit=15&status=All&cursor=cursor+%2B%2F%3D');
    await act(async () => next.resolve(page([task('1'), task('2')])));
    expect(result.current.tasks.map((item) => item.id)).toEqual(['1', '2']);
    expect(result.current.hasMore).toBe(false);
    await act(async () => result.current.loadMore());
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('ignores stale filter responses even when the transport does not honor abort', async () => {
    const old = deferred();
    const fresh = deferred();
    request.mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
    const { result, rerender } = renderHook(({ filter }) => useTasks(filter), { initialProps: { filter: 'All' } });
    const signal = request.mock.calls[0][1].signal;
    rerender({ filter: 'Completed' });
    expect(signal.aborted).toBe(true);
    await act(async () => fresh.resolve(page([task('new', 'Completed')])));
    await act(async () => old.resolve(page([task('old')], 'stale')));
    expect(result.current.tasks).toEqual([task('new', 'Completed')]);
    expect(result.current.loading).toBe(false);
    expect(result.current.hasMore).toBe(false);
  });

  it('preserves loaded tasks after a page failure and retries the failed cursor explicitly', async () => {
    request.mockResolvedValueOnce(page([task('1')], 'retry-cursor'));
    request.mockRejectedValueOnce(new Error('Network unavailable'));
    request.mockResolvedValueOnce(page([task('2')]));
    const { result } = renderHook(() => useTasks('All'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => result.current.loadMore());
    expect(result.current.tasks).toEqual([task('1')]);
    expect(result.current.error).toContain('Could not load more tasks');
    expect(result.current.loadingMore).toBe(false);
    expect(result.current.hasMore).toBe(true);
    // The hook never retries by itself; the UI gates its observer on error.
    expect(request).toHaveBeenCalledTimes(2);
    await act(async () => result.current.loadMore());
    expect(request.mock.calls[2][0]).toBe(request.mock.calls[1][0]);
    expect(result.current.tasks.map((item) => item.id)).toEqual(['1', '2']);
    expect(result.current.error).toBe('');
  });

  it('reloads the first page and discards a page still in flight', async () => {
    const oldMore = deferred();
    request.mockResolvedValueOnce(page([task('old')], 'old-cursor'));
    request.mockReturnValueOnce(oldMore.promise);
    request.mockResolvedValueOnce(page([task('fresh')]));
    const { result } = renderHook(() => useTasks('All'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => { void result.current.loadMore(); });
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.tasks).toEqual([task('fresh')]));
    await act(async () => oldMore.resolve(page([task('stale')])));
    expect(result.current.tasks).toEqual([task('fresh')]);
    expect(result.current.loadingMore).toBe(false);
    expect(request.mock.calls[2][0]).toBe('?limit=15&status=All');
  });

  it('aborts on unmount and handles initial load failure without load-more retries', async () => {
    request.mockRejectedValueOnce(new Error('Failed to fetch'));
    const { result, unmount } = renderHook(() => useTasks('All'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toContain('Check your connection');
    expect(result.current.hasMore).toBe(false);
    await act(async () => result.current.loadMore());
    expect(request).toHaveBeenCalledTimes(1);
    const signal = request.mock.calls[0][1].signal;
    unmount();
    expect(signal.aborted).toBe(true);
  });
});

describe('useTasks search pagination', () => {
  it('includes the search query in both the first page and every cursor page', async () => {
    request.mockResolvedValueOnce(page([task('one')], 'search-cursor'));
    request.mockResolvedValueOnce(page([task('two')]));
    const { result } = renderHook(() => useTasks('Pending', 'release notes & fixes'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    const initial = new URL(request.mock.calls[0][0], 'http://localhost');
    expect(initial.searchParams.get('q')).toBe('release notes & fixes');
    expect(initial.searchParams.get('status')).toBe('Pending');
    expect(initial.searchParams.get('limit')).toBe('15');
    await act(async () => result.current.loadMore());
    const next = new URL(request.mock.calls[1][0], 'http://localhost');
    expect(next.searchParams.get('q')).toBe('release notes & fixes');
    expect(next.searchParams.get('cursor')).toBe('search-cursor');
    expect(result.current.tasks.map((item) => item.id)).toEqual(['one', 'two']);
  });

  it('aborts stale search pagination and restarts a new search without the old cursor', async () => {
    const stalePage = deferred();
    request.mockResolvedValueOnce(page([task('old')], 'old-search-cursor'));
    request.mockReturnValueOnce(stalePage.promise);
    request.mockResolvedValueOnce(page([task('fresh')]));
    const { result, rerender } = renderHook(({ search }) => useTasks('All', search), { initialProps: { search: 'old search' } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => { void result.current.loadMore(); });
    const staleSignal = request.mock.calls[1][1].signal;
    rerender({ search: 'fresh search' });
    expect(staleSignal.aborted).toBe(true);
    await waitFor(() => expect(result.current.tasks).toEqual([task('fresh')]));
    const freshRequest = new URL(request.mock.calls[2][0], 'http://localhost');
    expect(freshRequest.searchParams.get('q')).toBe('fresh search');
    expect(freshRequest.searchParams.has('cursor')).toBe(false);
    await act(async () => stalePage.resolve(page([task('stale')], 'stale-cursor')));
    expect(result.current.tasks).toEqual([task('fresh')]);
    expect(result.current.loadingMore).toBe(false);
    expect(result.current.hasMore).toBe(false);
  });
});
