import { useSyncExternalStore } from "react";

/** A minimal external store: components subscribe to the slices they read, so viewport events never re-render the whole viewer. */
export function createStore<T extends object>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  const get = () => state;
  const set = (patch: Partial<T> | ((s: T) => Partial<T>)) => {
    const next = typeof patch === "function" ? patch(state) : patch;
    let changed = false;
    for (const k in next) if (!Object.is(next[k], state[k])) changed = true;
    if (!changed) return;
    state = { ...state, ...next };
    for (const l of listeners) l();
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  function use<S>(selector: (s: T) => S): S {
    return useSyncExternalStore(subscribe, () => selector(state), () => selector(initial));
  }
  return { get, set, subscribe, use };
}

/** A keyed store, for per-viewport state. */
export function createKeyedStore<V>() {
  const values = new Map<string, V>();
  const listeners = new Map<string, Set<() => void>>();
  const get = (key: string) => values.get(key);
  const set = (key: string, value: V) => {
    values.set(key, value);
    listeners.get(key)?.forEach((l) => l());
  };
  const remove = (key: string) => {
    values.delete(key);
    listeners.get(key)?.forEach((l) => l());
  };
  const subscribe = (key: string, l: () => void) => {
    let set = listeners.get(key);
    if (!set) listeners.set(key, (set = new Set()));
    set.add(l);
    return () => set!.delete(l);
  };
  function use(key: string | null): V | undefined {
    return useSyncExternalStore(
      (l) => (key ? subscribe(key, l) : () => {}),
      () => (key ? values.get(key) : undefined),
      () => undefined,
    );
  }
  return { get, set, remove, subscribe, use };
}
