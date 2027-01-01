/**
 * Minimal change bus. Repositories emit the topics they touched after every
 * write; screens subscribe through useQuery and re-run their query. This keeps
 * every widget in sync without a global store.
 */
export type Topic = 'tasks' | 'events' | 'habits' | 'goals' | 'notes' | 'documents' | 'categories' | 'metrics' | 'settings' | 'all';

type Listener = (topics: Set<Topic>) => void;
const listeners = new Set<Listener>();
let pending: Set<Topic> | null = null;

export function emitChange(...topics: Topic[]) {
  // Coalesce bursts of writes into one notification per tick.
  if (!pending) {
    pending = new Set();
    setTimeout(() => {
      const t = pending!;
      pending = null;
      listeners.forEach((l) => l(t));
    }, 0);
  }
  topics.forEach((t) => pending!.add(t));
}

export function subscribe(l: Listener) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
