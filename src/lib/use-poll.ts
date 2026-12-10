"use client";

import { useEffect, useState } from "react";

/**
 * Polls a JSON endpoint. This is the live-update path for every screen
 * (status flip, office briefs, phone inbox), so it works on any network
 * and any store without a realtime socket.
 */
export function usePoll<T>(url: string | null, intervalMs = 1500) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    const tick = async () => {
      try {
        const res = await fetch(url, { cache: "no-store" });
        const json = await res.json();
        if (stopped) return;
        if (!res.ok) setError(json.error ?? `Error ${res.status}`);
        else {
          setError(null);
          setData(json as T);
        }
      } catch {
        if (!stopped) setError("Can't reach the server. Retrying…");
      }
      if (!stopped) timer = setTimeout(tick, intervalMs);
    };
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [url, intervalMs]);

  return { data, error };
}
