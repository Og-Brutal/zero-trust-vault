"use client";

import { useEffect, useState } from "react";
import { API_URL } from "@/lib/api";

type State = { kind: "checking" } | { kind: "ok"; ms: number } | { kind: "down" };

/** Live backend telemetry: pings /health and reports round-trip latency. */
export function SystemStatus({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<State>({ kind: "checking" });

  useEffect(() => {
    let alive = true;
    const ping = async () => {
      const t0 = performance.now();
      try {
        const r = await fetch(`${API_URL}/health`, { credentials: "include", cache: "no-store" });
        const d = await r.json();
        if (alive) setState(r.ok && d.status === "ok" ? { kind: "ok", ms: Math.round(performance.now() - t0) } : { kind: "down" });
      } catch {
        if (alive) setState({ kind: "down" });
      }
    };
    ping();
    const id = setInterval(ping, 15000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const color = state.kind === "ok" ? "text-signal" : state.kind === "down" ? "text-flare" : "text-fg-faint";
  const label = state.kind === "ok" ? "API online" : state.kind === "down" ? "API offline" : "Probing API";

  return (
    <div role="status" aria-live="polite" className="flex items-center gap-2.5 font-mono text-[11px] tracking-wider uppercase">
      <span className={`relative inline-block size-1.5 rounded-full bg-current ${color} ${state.kind === "ok" ? "pulse" : ""}`} />
      {!compact && <span className="text-fg-muted">{label}</span>}
      {!compact && state.kind === "ok" && <span className="text-fg-faint tabular-nums">{state.ms}ms</span>}
      {compact && <span className="sr-only">{label}</span>}
    </div>
  );
}
