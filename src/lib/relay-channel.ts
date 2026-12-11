/**
 * Same-browser signal from the intake screen to the Relay view. Carries only
 * timings and counts, never text. Works offline: no server involved.
 */
export type RelayEvent =
  | { type: "reset" }
  | { type: "route"; at: number; removed: number; scrubMs: number; gateMs: number; crisis: boolean; tagMode: boolean; role: string }
  | { type: "routed"; source: string; aiMs: number; rankMs: number; stops: number; needs: number; crisis: boolean }
  | { type: "sent"; id: string; sentAfter: number };

const NAME = "baton-relay";

export function relayEmit(e: RelayEvent) {
  if (typeof BroadcastChannel === "undefined") return;
  const ch = new BroadcastChannel(NAME);
  ch.postMessage(e);
  ch.close();
}

export function relayListen(fn: (e: RelayEvent) => void): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const ch = new BroadcastChannel(NAME);
  ch.onmessage = (m) => fn(m.data as RelayEvent);
  return () => ch.close();
}
