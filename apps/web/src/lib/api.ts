import { useCallback, useEffect, useState } from "react";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { Accept: "application/json", ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
  });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      msg = ((await res.json()) as { error?: string }).error ?? msg;
    } catch {
      /* cuerpo no JSON */
    }
    throw new ApiError(res.status, msg);
  }
  return (await res.json()) as T;
}

export interface Query<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
}

/** GET con recarga manual y, opcionalmente, sondeo periódico. */
export function useQuery<T>(path: string | null, pollMs?: number): Query<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<Error>();
  const [loading, setLoading] = useState(path !== null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (path === null) return;
    let alive = true;
    const run = () =>
      api<T>(path)
        .then((d) => alive && (setData(d), setError(undefined)))
        .catch((e: Error) => alive && setError(e))
        .finally(() => alive && setLoading(false));
    run();
    const id = pollMs ? setInterval(run, pollMs) : undefined;
    return () => {
      alive = false;
      if (id) clearInterval(id);
    };
  }, [path, pollMs, tick]);

  return { data, error, loading, reload };
}
