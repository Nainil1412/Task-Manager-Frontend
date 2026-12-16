import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from '../services/api.js';

const EMPTY_COUNTS = { All: 0, Pending: 0, Completed: 0 };
const PAGE_SIZE = 15;

function pagePath(filter, cursor, search) {
  const query = new URLSearchParams({ limit: String(PAGE_SIZE), status: filter });
  if (search) query.set('q', search);
  if (cursor) query.set('cursor', cursor);
  return `?${query.toString()}`;
}

function uniqueTasks(tasks) {
  const seen = new Set();
  return tasks.filter((task) => {
    if (seen.has(task.id)) return false;
    seen.add(task.id);
    return true;
  });
}

function errorMessage(error, more = false) {
  const action = more ? 'load more tasks' : 'load tasks';
  return error.message && error.message !== 'Failed to fetch'
    ? `Could not ${action}. ${error.message}`
    : `Could not ${action}. Check your connection and try again.`;
}

export function useTasks(filter, search = '') {
  const [tasks, setTasks] = useState([]);
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const generationRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    // An object identity protects against stale results, including fetch mocks or
    // transports that resolve even after their AbortSignal has been cancelled.
    const generation = { filter, search, controller, busy: true, cursor: null, hasMore: false };
    generationRef.current = generation;
    setTasks([]);
    setTotal(0);
    setHasMore(false);
    setLoading(true);
    setLoadingMore(false);
    setError('');

    const isCurrent = () => generationRef.current === generation && !controller.signal.aborted;
    request(pagePath(filter, null, search), { signal: controller.signal })
      .then((page) => {
        if (!isCurrent()) return;
        generation.cursor = page.nextCursor;
        generation.hasMore = Boolean(page.hasMore && page.nextCursor);
        setTasks(uniqueTasks(page.tasks));
        setCounts(page.counts);
        setTotal(page.total);
        setHasMore(generation.hasMore);
      })
      .catch((failure) => {
        if (isCurrent() && failure.name !== 'AbortError') setError(errorMessage(failure));
      })
      .finally(() => {
        if (!isCurrent()) return;
        generation.busy = false;
        setLoading(false);
      });

    return () => controller.abort();
  }, [filter, search, revision]);

  const loadMore = useCallback(async () => {
    const generation = generationRef.current;
    if (!generation || generation.filter !== filter || generation.search !== search || generation.controller.signal.aborted || generation.busy || !generation.hasMore) return;
    // Set the lock before any await so simultaneous observer and button events
    // cannot send the same cursor twice. A failed page keeps its cursor for retry.
    generation.busy = true;
    setLoadingMore(true);
    setError('');
    const isCurrent = () => generationRef.current === generation && !generation.controller.signal.aborted;
    try {
      const page = await request(pagePath(filter, generation.cursor, search), { signal: generation.controller.signal });
      if (!isCurrent()) return;
      generation.cursor = page.nextCursor;
      generation.hasMore = Boolean(page.hasMore && page.nextCursor);
      setTasks((current) => uniqueTasks([...current, ...page.tasks]));
      setCounts(page.counts);
      setTotal(page.total);
      setHasMore(generation.hasMore);
    } catch (failure) {
      if (isCurrent() && failure.name !== 'AbortError') setError(errorMessage(failure, true));
    } finally {
      if (isCurrent()) {
        generation.busy = false;
        setLoadingMore(false);
      }
    }
  }, [filter, search]);

  const reload = useCallback(() => {
    // Invalidate immediately, even before React commits the next effect.
    generationRef.current?.controller.abort();
    setRevision((current) => current + 1);
  }, []);

  return { tasks, counts, total, loading, loadingMore, error, hasMore, loadMore, reload };
}

export default useTasks;
