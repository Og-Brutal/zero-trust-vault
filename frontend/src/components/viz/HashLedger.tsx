"use client";

import { useCallback, useEffect, useState } from "react";
import { sha256Hex } from "@/lib/bytes";

type Entry = { id: number; t: string; actor: string; action: string; target: string; prev: string; hash: string };

const SEED = [
  { t: "09:14:02", actor: "ayesha", action: "LOGIN_OK", target: "—" },
  { t: "09:15:40", actor: "ayesha", action: "UPLOAD", target: "q3-report.pdf" },
  { t: "09:17:11", actor: "ayesha", action: "SHARE", target: "q3-report.pdf → bilal:viewer" },
  { t: "10:02:57", actor: "bilal", action: "DOWNLOAD", target: "q3-report.pdf" },
  { t: "11:30:05", actor: "ayesha", action: "REVOKE", target: "bilal ✕ q3-report.pdf" },
  { t: "11:31:48", actor: "bilal", action: "DENIED", target: "q3-report.pdf" },
];

const GENESIS = "0".repeat(64);
const payload = (e: Pick<Entry, "t" | "actor" | "action" | "target">) => `${e.t}|${e.actor}|${e.action}|${e.target}`;

type Status = "valid" | "altered" | "broken";

async function buildLedger(): Promise<Entry[]> {
  let prev = GENESIS;
  const out: Entry[] = [];
  for (const [i, e] of SEED.entries()) {
    const hash = await sha256Hex(prev + payload(e));
    out.push({ id: i + 1, ...e, prev, hash });
    prev = hash;
  }
  return out;
}

/**
 * Tamper-evident audit ledger. Each entry stores prev_hash and
 * hash = H(prev_hash || entry). The verifier recomputes the chain from genesis;
 * the first mismatch is "altered", everything after it can no longer be trusted.
 * (The server uses HMAC-SHA256 with a secret key; SHA-256 here for the demo.)
 */
export function HashLedger() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [status, setStatus] = useState<Status[]>([]);
  const [lastAction, setLastAction] = useState<string>("");

  const seal = useCallback(() => {
    buildLedger().then((out) => {
      setEntries(out);
      setLastAction("");
    });
  }, []);

  useEffect(() => {
    let alive = true;
    buildLedger().then((out) => alive && setEntries(out));
    return () => {
      alive = false;
    };
  }, []);

  // Verify: walk from genesis, recompute every link.
  useEffect(() => {
    (async () => {
      let expectedPrev = GENESIS;
      let broken = false;
      const s: Status[] = [];
      for (const e of entries) {
        if (broken) {
          s.push("broken");
          continue;
        }
        const recomputed = await sha256Hex(e.prev + payload(e));
        if (e.prev !== expectedPrev || recomputed !== e.hash) {
          s.push("altered");
          broken = true;
        } else s.push("valid");
        expectedPrev = e.hash;
      }
      setStatus(s);
    })();
  }, [entries]);

  const alter = (id: number) => {
    setEntries((xs) => xs.map((x) => (x.id === id ? { ...x, action: x.action === "DENIED" ? "ALLOWED" : "VIEW", target: x.target } : x)));
    setLastAction(`entry #${id} rewritten in the database`);
  };
  const remove = (id: number) => {
    setEntries((xs) => xs.filter((x) => x.id !== id));
    setLastAction(`entry #${id} deleted from the database`);
  };

  const firstBad = status.findIndex((s) => s !== "valid");
  const intact = entries.length > 0 && firstBad === -1;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <p aria-live="polite" className="font-mono text-[12px]">
          {intact ? (
            <span className="text-signal">● chain verified · {entries.length} entries · genesis → head intact</span>
          ) : firstBad >= 0 ? (
            <span className="text-flare">
              ✕ chain broken at #{entries[firstBad]?.id} — {lastAction}
            </span>
          ) : (
            <span className="text-fg-faint">verifying…</span>
          )}
        </p>
        <button type="button" onClick={seal} className="btn btn-ghost py-2! text-[11px]!">
          Reset ledger
        </button>
      </div>

      <ol className="scroll-x -mx-4 flex snap-x gap-0 overflow-x-auto px-4 pb-4 sm:-mx-0 sm:px-0">
        {entries.map((e, i) => {
          const st = status[i] ?? "valid";
          const tone =
            st === "altered"
              ? "border-flare/60 bg-flare-dim"
              : st === "broken"
                ? "border-amber/30 opacity-60"
                : "border-line hover:border-line-strong";
          return (
            <li key={e.id} className="group flex shrink-0 snap-start items-stretch">
              <article
                className={`relative w-60 border bg-ink-2 p-4 transition-all duration-500 ${tone}`}
                style={{ borderRadius: "var(--radius)" }}
              >
                <header className="flex items-baseline justify-between font-mono text-[10px] tracking-widest text-fg-faint uppercase">
                  <span>#{String(e.id).padStart(3, "0")}</span>
                  <span>{e.t}</span>
                </header>
                <p
                  className={`mt-3 font-display text-xl tracking-tight ${
                    e.action === "DENIED" ? "text-flare" : e.action === "REVOKE" ? "text-amber" : "text-fg"
                  }`}
                >
                  {e.action}
                </p>
                <p className="mt-1 truncate text-[13px] text-fg-muted" title={e.target}>
                  <span className="text-ion">{e.actor}</span> · {e.target}
                </p>
                <dl className="mt-4 space-y-1 font-mono text-[10.5px] text-fg-faint">
                  <div className="flex gap-2">
                    <dt>prev</dt>
                    <dd className="truncate">{e.prev.slice(0, 16)}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt>hash</dt>
                    <dd className={`truncate ${st === "valid" ? "text-signal/80" : "text-flare"}`}>{e.hash.slice(0, 16)}</dd>
                  </div>
                </dl>
                <div className="mt-4 flex gap-4 border-t border-line pt-3 font-mono text-[10px] tracking-wider uppercase opacity-60 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                  <button type="button" onClick={() => alter(e.id)} className="text-fg-muted hover:text-flare">
                    Alter
                  </button>
                  <button type="button" onClick={() => remove(e.id)} className="text-fg-muted hover:text-flare">
                    Delete
                  </button>
                </div>
              </article>
              {i < entries.length - 1 && (
                <div aria-hidden className="flex w-10 items-center">
                  <span
                    className={`h-px w-full transition-colors duration-500 ${
                      status[i + 1] === "valid" ? "bg-signal/50" : "bg-flare/50"
                    }`}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
