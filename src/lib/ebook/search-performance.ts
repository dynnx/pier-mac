/** Share one index build among concurrent callers; refresh invalidates in-flight builds. */
export function createAsyncIndexCache<K, V>() {
  const values = new Map<K, V>();
  const pending = new Map<K, Promise<V>>();

  return {
    peek(key: K): V | undefined {
      return values.get(key);
    },
    read(key: K, load: () => Promise<V>): Promise<V> {
      if (values.has(key)) return Promise.resolve(values.get(key)!);
      const running = pending.get(key);
      if (running) return running;
      const request = Promise.resolve()
        .then(load)
        .then((value) => {
          if (pending.get(key) === request) values.set(key, value);
          return value;
        })
        .finally(() => {
          if (pending.get(key) === request) pending.delete(key);
        });
      pending.set(key, request);
      return request;
    },
    invalidate(key?: K): void {
      if (key === undefined) {
        values.clear();
        pending.clear();
      } else {
        values.delete(key);
        pending.delete(key);
      }
    },
  };
}

/**
 * Starts the open catalogues at once and the sites that need heavy work in the page only after
 * those are done, so one difficult site can never use up everyone else's time.
 */
export function inSearchOrder<P, T>(
  list: P[],
  heavy: (item: P) => boolean,
  waitFor: (item: P) => boolean,
  run: (item: P) => Promise<T>,
): Promise<T>[] {
  const started = new Map<P, Promise<T>>();
  for (const item of list) if (!heavy(item)) started.set(item, run(item));
  const ready = Promise.allSettled([...started].filter(([item]) => waitFor(item)).map(([, p]) => p));
  return list.map((item) => started.get(item) ?? ready.then(() => run(item)));
}

/** Stop awaiting stale or unresponsive providers, even when their SDK ignores AbortSignal. */
export function withSearchDeadline<T>(
  start: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  parentSignal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      parentSignal?.removeEventListener("abort", abort);
      callback();
    };
    const stop = (message: string) => {
      controller.abort();
      finish(() => reject(new Error(message)));
    };
    const abort = () => stop("Search cancelled.");
    const timer = setTimeout(() => stop("Took too long to answer."), timeoutMs);
    parentSignal?.addEventListener("abort", abort, { once: true });
    if (parentSignal?.aborted) {
      abort();
      return;
    }
    try {
      start(controller.signal).then(
        (value) => finish(() => resolve(value)),
        (error) => finish(() => reject(error)),
      );
    } catch (error) {
      finish(() => reject(error));
    }
  });
}
