"use client";

import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { verifyDocument, type Doc, type VerifyResult } from "@/lib/documents";

const STEPS = [
  { title: "Unwrap the file's key", note: "Decrypt the data key with the master key" },
  { title: "Check the GCM tag", note: "Proves the ciphertext wasn't changed or swapped" },
  { title: "Compare SHA-256", note: "Against the hash recorded at upload" },
];

/** Which step a server-side failure belongs to, from the reason the API gives. */
function failedStep(reason: string | null): number {
  if (!reason) return 1;
  if (reason.includes("SHA-256")) return 2;
  return 1; // missing file, tag mismatch, wrong key/AAD
}

/**
 * Runs the server-side integrity check and walks through its steps. The verdict
 * comes from the server; the step-by-step reveal only paces how it's shown.
 */
export function IntegrityCheck({ doc, onResult }: { doc: Doc; onResult: (docId: string, r: VerifyResult) => void }) {
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(0); // how many steps have been revealed

  useEffect(() => {
    let alive = true;
    verifyDocument(doc.id)
      .then((r) => {
        if (!alive) return;
        setResult(r);
        onResult(doc.id, r);
      })
      .catch((e) => alive && setError(e instanceof ApiError ? e.message : "Couldn't run the check."));
    return () => {
      alive = false;
    };
  }, [doc.id, onResult]);

  const stopAt = result && !result.ok ? failedStep(result.reason) : STEPS.length - 1;
  useEffect(() => {
    if (!result || shown > stopAt) return;
    const t = setTimeout(() => setShown((n) => n + 1), 320);
    return () => clearTimeout(t);
  }, [result, shown, stopAt]);

  const finished = result !== null && shown > stopAt;

  if (error) {
    return <p className="swap-in rounded-md border border-danger/30 bg-danger-dim px-3 py-2 text-danger">{error}</p>;
  }

  return (
    <div className="swap-in rounded-md border border-line bg-ink-2 p-4">
      <ol className="grid gap-3 sm:grid-cols-3">
        {STEPS.map((s, i) => {
          const state =
            i < shown ? (result && !result.ok && i === stopAt ? "fail" : "ok") : i === shown && !finished ? "running" : "waiting";
          return (
            <li key={s.title} className="flex gap-3">
              <span
                className={`relative grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold transition-colors ${
                  state === "ok"
                    ? "node-pop bg-accent text-white"
                    : state === "fail"
                      ? "node-pop bg-danger text-white"
                      : "border-2 border-line-strong"
                }`}
              >
                {state === "ok" ? "✓" : state === "fail" ? "✕" : null}
                {state === "running" && <span className="ring-spin absolute inset-[-2px] rounded-full border-2 border-transparent border-t-accent" />}
              </span>
              <span>
                <span className={`block font-medium ${state === "waiting" ? "text-fg-faint" : state === "fail" ? "text-danger" : "text-fg"}`}>
                  {s.title}
                </span>
                <span className="block text-xs text-fg-faint">{s.note}</span>
              </span>
            </li>
          );
        })}
      </ol>

      <div aria-live="polite" className="mt-4 min-h-6 border-t border-line pt-3">
        {finished && result?.ok && (
          <p className="swap-in text-accent">
            <span className="font-medium">Intact.</span> The stored file matches what was uploaded, bit for bit.
          </p>
        )}
        {finished && result && !result.ok && (
          <p className="swap-in text-danger">
            <span className="font-medium">Modified.</span> {result.reason}. The server will refuse to return this file.
          </p>
        )}
        {!finished && <p className="text-fg-faint">Checking on the server…</p>}
      </div>
    </div>
  );
}
