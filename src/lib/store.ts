import { useSyncExternalStore } from 'react'

/** Minimal external store: no dependency, works with React 19 concurrent rendering. */
export interface Store<T> {
  get: () => T
  set: (next: Partial<T> | ((prev: T) => Partial<T>)) => void
  subscribe: (fn: () => void) => () => void
}

export function createStore<T extends object>(initial: T, onChange?: (state: T) => void): Store<T> {
  let state = initial
  const listeners = new Set<() => void>()
  return {
    get: () => state,
    set: (next) => {
      const patch = typeof next === 'function' ? next(state) : next
      state = { ...state, ...patch }
      onChange?.(state)
      listeners.forEach((l) => l())
    },
    subscribe: (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
}

export function useStore<T extends object, S>(store: Store<T>, select: (s: T) => S): S {
  return useSyncExternalStore(
    store.subscribe,
    () => select(store.get()),
    () => select(store.get()),
  )
}
