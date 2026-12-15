import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

export type ResourceState<T> =
  | { status: 'loading'; data?: T }
  | { status: 'success'; data: T }
  | { status: 'error'; error: unknown; data?: T };

interface Entry {
  state: ResourceState<unknown>;
  listeners: Set<() => void>;
  inFlight: boolean;
  /** Asked to load again while a load was running: its result is stale, so load once more. */
  again: boolean;
  started: boolean;
  /** Last loader used, so the entry can be refreshed from outside a component. */
  load?: () => Promise<unknown>;
}

/**
 * Small keyed cache for async provider calls. Results are shared between
 * screens and survive navigation for the session; a new key (for example,
 * after connecting a store) loads again. Kept deliberately small: the app
 * has one data source and no need for a full query library.
 */
const cache = new Map<string, Entry>();

function entryFor(key: string): Entry {
  let entry = cache.get(key);
  if (!entry) {
    entry = {
      state: { status: 'loading' },
      listeners: new Set(),
      inFlight: false,
      again: false,
      started: false,
    };
    cache.set(key, entry);
  }
  return entry;
}

function setState(entry: Entry, state: ResourceState<unknown>) {
  entry.state = state;
  entry.listeners.forEach((l) => {
    l();
  });
}

function start(key: string, load: () => Promise<unknown>) {
  const entry = entryFor(key);
  entry.load = load;
  if (entry.inFlight) {
    entry.again = true;
    return;
  }
  entry.inFlight = true;
  entry.started = true;
  const previous = 'data' in entry.state ? entry.state.data : undefined;
  if (entry.state.status !== 'loading') {
    setState(entry, previous === undefined ? { status: 'loading' } : { status: 'loading', data: previous });
  }
  const finish = () => {
    entry.inFlight = false;
    if (!entry.again) return false;
    entry.again = false;
    if (entry.load) start(key, entry.load);
    return true;
  };
  load().then(
    (data) => {
      if (finish()) return;
      setState(entry, { status: 'success', data });
    },
    (error: unknown) => {
      if (finish()) return;
      setState(
        entry,
        previous === undefined ? { status: 'error', error } : { status: 'error', error, data: previous },
      );
    },
  );
}

export function useResource<T>(
  key: string,
  load: () => Promise<T>,
): ResourceState<T> & { reload: () => void } {
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  const subscribe = useCallback(
    (listener: () => void) => {
      const entry = entryFor(key);
      entry.listeners.add(listener);
      return () => {
        entry.listeners.delete(listener);
      };
    },
    [key],
  );
  // Each entry only ever holds the type its loader returns, so this narrowing is safe.
  const getSnapshot = useCallback(() => entryFor(key).state as ResourceState<T>, [key]);
  const state = useSyncExternalStore(subscribe, getSnapshot);

  useEffect(() => {
    if (!entryFor(key).started) start(key, () => loadRef.current());
  }, [key]);

  const reload = useCallback(() => {
    start(key, () => loadRef.current());
  }, [key]);

  return { ...state, reload };
}

/**
 * Loads matching entries again (for example every library after linking an
 * account). Entries nobody is showing are dropped and load when next used.
 */
export function refreshResources(matches: (key: string) => boolean) {
  for (const [key, entry] of cache) {
    if (!matches(key)) continue;
    if (entry.listeners.size > 0 && entry.load) start(key, entry.load);
    else cache.delete(key);
  }
}

/** Empties the cache. For tests. */
export function clearResourceCache() {
  cache.clear();
}
