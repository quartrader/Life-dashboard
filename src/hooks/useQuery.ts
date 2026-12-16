import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribe, Topic } from '@/db/bus';

/**
 * Run an async query, re-running it whenever one of `topics` changes or the
 * deps change. Keeps the previous data while refreshing to avoid flicker.
 */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[], topics: Topic[]) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const seq = useRef(0);

  const run = useCallback(async () => {
    const id = ++seq.current;
    try {
      const r = await fnRef.current();
      if (id === seq.current) {
        setData(r);
        setError(null);
      }
    } catch (e) {
      if (id === seq.current) setError(e as Error);
      console.warn(e);
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const topicKey = topics.join(',');
  useEffect(() => {
    return subscribe((changed) => {
      if (changed.has('all') || topics.some((t) => changed.has(t))) run();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicKey, run]);

  return { data, error, loading, refresh: run };
}
