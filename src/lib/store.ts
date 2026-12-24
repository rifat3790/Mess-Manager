import { useSyncExternalStore } from 'react';

/** A value outside React, for things that outlive a page. */
export function createStore<T>(initial: T) {
  let value = initial;
  const watchers = new Set<() => void>();
  const watch = (watcher: () => void) => {
    watchers.add(watcher);
    return () => void watchers.delete(watcher);
  };
  const get = () => value;
  return {
    get,
    set(next: T | ((current: T) => T)) {
      value = typeof next === 'function' ? (next as (current: T) => T)(value) : next;
      watchers.forEach((watcher) => watcher());
    },
    use: () => useSyncExternalStore(watch, get, () => initial),
  };
}
