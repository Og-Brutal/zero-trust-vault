"use client";

import { useCallback, useEffect, useState } from "react";
import { sha256Hex } from "@/lib/bytes";

type Entry = { id: number; t: string; actor: string; action: string; target: string; prev: string; hash: string };

const SEED = [
  { t: "09:14:02", actor: "ayesha", action: "LOGIN_OK", target: "" },
  { t: "09:15:40", actor: "ayesha", action: "UPLOAD", target: "q3-report.pdf" },
  { t: "09:17:11", actor: "ayesha", action: "SHARE", target: "q3-report.pdf → bilal (viewer)" },
  { t: "10:02:57", actor: "bilal", action: "DOWNLOAD", target: "q3-report.pdf" },
  { t: "11:30:05", actor: "ayesha", action: "REVOKE", target: "bilal, q3-report.pdf" },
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
 * Hash-chained audit log. Each row stores prev_hash and hash = H(prev_hash || row).
 * Verification recomputes the chain from the start; the first mismatch is where
 * someone changed the log, and nothing after it can be trusted.
 * (The server will use HMAC-SHA256 with a secret key; plain SHA-256 here.)
 */
export function HashLedger() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [status, setStatus] = useState<Status[]>([]);
  const [lastAction, setLastAction] = useState("");

  const reset = useCallback(() => {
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
    setEntries((xs) => xs.map((x) => (x.id === id ? { ...x, action: x.action === "DENIED" ? "ALLOWED" : "VIEW" } : x)));
    setLastAction(`row ${id} was edited`);
  };
  const remove = (id: number) => {
    setEntries((xs) => xs.filter((x) => x.id !== id));
    setLastAction(`row ${id} was deleted`);
  };

  const firstBad = status.findIndex((s) => s !== "valid");
  const intact = entries.length > 0 && firstBad === -1;

  return (
    <div className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 text-sm">
        <p aria-live="polite">
          {intact ? (
            <span className="text-fg-muted">Chain check passed for all {entries.length} rows.</span>
          ) : firstBad >= 0 ? (
            <span className="text-danger">
              Chain check failed at row {entries[firstBad]?.id} ({lastAction}).
            </span>
          ) : (
            <span className="text-fg-faint">Checking…</span>
          )}
        </p>
        <button type="button" onClick={reset} className="btn btn-ghost py-1.5! text-sm!">
          Reset
        </button>
      </div>

      <div className="scroll-x overflow-x-auto">
        <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
          <thead className="text-fg-faint">
            <tr>
              <th scope="col" className="py-2.5 pr-3 pl-4 font-normal">#</th>
              <th scope="col" className="py-2.5 pr-3 font-normal">Time</th>
              <th scope="col" className="py-2.5 pr-3 font-normal">User</th>
              <th scope="col" className="py-2.5 pr-3 font-normal">Event</th>
              <th scope="col" className="py-2.5 pr-3 font-normal">prev_hash</th>
              <th scope="col" className="py-2.5 pr-3 font-normal">hash</th>
              <th scope="col" className="py-2.5 pr-4 font-normal">
                <span className="sr-only">Try tampering</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e, i) => {
              const st = status[i] ?? "valid";
              return (
                <tr
                  key={e.id}
                  className={`border-t border-line ${st === "altered" ? "bg-danger-dim" : ""} ${st === "broken" ? "text-fg-faint" : ""}`}
                >
                  <td className="py-2.5 pr-3 pl-4 text-fg-faint tabular-nums">{e.id}</td>
                  <td className="py-2.5 pr-3 tabular-nums text-fg-muted">{e.t}</td>
                  <td className="py-2.5 pr-3">{e.actor}</td>
                  <td className="py-2.5 pr-3">
                    <span className="font-mono text-[13px]">{e.action}</span>
                    {e.target && <span className="ml-2 text-fg-muted">{e.target}</span>}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[12px] text-fg-faint">{e.prev.slice(0, 10)}</td>
                  <td className={`py-2.5 pr-3 font-mono text-[12px] ${st === "valid" ? "text-fg-muted" : "text-danger"}`}>
                    {e.hash.slice(0, 10)}
                  </td>
                  <td className="py-2.5 pr-4 text-right whitespace-nowrap">
                    <button type="button" onClick={() => alter(e.id)} className="text-fg-faint hover:text-danger">
                      edit
                    </button>
                    <span className="mx-1.5 text-fg-faint">/</span>
                    <button type="button" onClick={() => remove(e.id)} className="text-fg-faint hover:text-danger">
                      delete
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
