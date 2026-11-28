"use client";

import { useRef, useState, type DragEvent } from "react";
import { ApiError } from "@/lib/api";
import { ACCEPT, MAX_MB, formatSize, uploadDocument, type Doc } from "@/lib/documents";

type Phase = "sending" | "sealing" | "done" | "error";
type Item = {
  key: number;
  name: string;
  size: number;
  phase: Phase;
  progress: number;
  message?: string;
  sha?: string;
  closing?: boolean;
};

const ALLOWED = new Set(ACCEPT.split(","));
const DONE_VISIBLE_MS = 2600; // how long a finished upload stays before it folds away
const MIN_SEAL_MS = 450; // keep the "Encrypt" step visible long enough to be seen
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Drag-and-drop upload. Each file shows a send → encrypt → store pipeline, then folds away. */
export function UploadZone({ onUploaded }: { onUploaded: (doc: Doc) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const counter = useRef(0);

  const patch = (key: number, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));

  const close = (key: number) => {
    patch(key, { closing: true });
    setTimeout(() => setItems((xs) => xs.filter((x) => x.key !== key)), 450);
  };

  async function handle(files: FileList | File[]) {
    for (const file of Array.from(files)) {
      const key = ++counter.current;
      const ext = "." + (file.name.split(".").pop() ?? "").toLowerCase();
      setItems((xs) => [...xs, { key, name: file.name, size: file.size, phase: "sending", progress: 0 }]);

      // Friendly early checks. The server enforces the same rules regardless.
      if (!ALLOWED.has(ext)) {
        patch(key, { phase: "error", message: `${ext.slice(1).toUpperCase() || "This"} files aren't allowed` });
        continue;
      }
      if (file.size > MAX_MB * 1024 * 1024) {
        patch(key, { phase: "error", message: `Larger than ${MAX_MB} MB` });
        continue;
      }

      let sealStart = 0;
      try {
        const doc = await uploadDocument(file, (f) => {
          if (f >= 1 && !sealStart) sealStart = performance.now();
          patch(key, { progress: f, phase: f >= 1 ? "sealing" : "sending" });
        });
        patch(key, { phase: "sealing", progress: 1 });
        await sleep(Math.max(0, MIN_SEAL_MS - (performance.now() - (sealStart || performance.now()))));
        patch(key, { phase: "done", sha: doc.sha256 });
        onUploaded(doc);
        setTimeout(() => close(key), DONE_VISIBLE_MS);
      } catch (e) {
        patch(key, { phase: "error", message: e instanceof ApiError ? e.message : "Upload failed" });
      }
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files.length) handle(e.dataTransfer.files);
  }

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={`relative rounded-[var(--radius)] border-2 border-dashed px-6 py-10 text-center transition-all duration-200 ${
          over ? "scale-[1.01] border-accent bg-accent-dim" : "border-line-strong bg-ink-2 hover:border-fg-faint"
        }`}
      >
        <p className="serif text-2xl font-medium">{over ? "Drop to encrypt and upload" : "Drop files here"}</p>
        <p className="mt-1.5 text-sm text-fg-muted">
          or{" "}
          <button type="button" onClick={() => input.current?.click()} className="font-medium text-accent underline-offset-4 hover:underline">
            choose from your computer
          </button>
        </p>
        <p className="mt-4 text-xs text-fg-faint">PDF, Office, text, images or ZIP · up to {MAX_MB} MB each</p>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            if (e.target.files) handle(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <ul aria-live="polite">
        {items.map((it) => (
          <li key={it.key} className={`fold mt-3 ${it.closing ? "is-closed" : ""}`}>
            <div>
              <Pipeline item={it} onDismiss={() => close(it.key)} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

type NodeState = "waiting" | "active" | "done" | "failed";

function Pipeline({ item, onDismiss }: { item: Item; onDismiss: () => void }) {
  const { phase } = item;
  const failed = phase === "error";
  const nodes: { label: string; state: NodeState; caption: string }[] = [
    {
      label: "Send",
      state: failed ? "failed" : phase === "sending" ? "active" : "done",
      caption: phase === "sending" ? `${Math.round(item.progress * 100)}%` : failed ? "Stopped" : "Received",
    },
    {
      label: "Encrypt",
      state: failed ? "waiting" : phase === "sealing" ? "active" : phase === "done" ? "done" : "waiting",
      caption: phase === "sealing" ? "AES-256-GCM…" : phase === "done" ? "New key" : "",
    },
    {
      label: "Store",
      state: failed ? "waiting" : phase === "done" ? "done" : "waiting",
      caption: phase === "done" ? "Saved" : "",
    },
  ];
  const linkFill = [
    phase === "sending" ? item.progress * 0.5 : failed ? 0 : 1,
    phase === "done" ? 1 : phase === "sealing" ? 0.5 : 0,
  ];

  return (
    <div
      className={`swap-in relative flex flex-col gap-5 overflow-hidden rounded-[var(--radius)] border px-5 py-4 transition-colors duration-500 sm:flex-row sm:items-center sm:gap-8 ${
        failed ? "border-danger/30 bg-danger-dim" : phase === "done" ? "border-accent/30 bg-accent-dim" : "border-line bg-ink-2"
      }`}
    >
      <div className="min-w-0 sm:w-52">
        <p className="truncate font-medium" title={item.name}>
          {item.name}
        </p>
        <p className={`text-sm ${failed ? "text-danger" : "text-fg-faint"}`}>
          {failed ? item.message : formatSize(item.size)}
          {item.sha && <span className="ml-2 font-mono text-xs">sha {item.sha.slice(0, 8)}</span>}
        </p>
      </div>

      <ol className="flex flex-1 items-start" aria-label={`Upload progress for ${item.name}`}>
        {nodes.map((n, i) => (
          <li key={n.label} className="flex flex-1 items-start last:flex-none">
            <div className="flex w-16 flex-col items-center text-center">
              <Node state={n.state} progress={i === 0 && phase === "sending" ? item.progress : undefined} index={i} />
              <span className={`mt-1.5 text-xs font-medium ${n.state === "waiting" ? "text-fg-faint" : n.state === "failed" ? "text-danger" : "text-fg"}`}>
                {n.label}
              </span>
              <span className="h-4 text-[11px] text-fg-faint tabular-nums">{n.caption}</span>
            </div>
            {i < nodes.length - 1 && (
              <div className="mt-[13px] h-[2px] flex-1 overflow-hidden rounded-full bg-line-strong" aria-hidden>
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-500"
                  style={{ width: `${linkFill[i] * 100}%`, transitionTimingFunction: "var(--ease)" }}
                />
              </div>
            )}
          </li>
        ))}
      </ol>

      {(phase === "done" || failed) && (
        <button
          type="button"
          onClick={onDismiss}
          className="absolute top-2 right-3 text-sm text-fg-faint hover:text-fg sm:static"
          aria-label={`Dismiss ${item.name}`}
        >
          ✕
        </button>
      )}
      {phase === "done" && (
        <span
          aria-hidden
          className="absolute bottom-0 left-0 h-[2px] bg-accent/60"
          style={{ animation: `shrink ${DONE_VISIBLE_MS}ms linear forwards` }}
        />
      )}
      <style>{`@keyframes shrink { from { width: 100% } to { width: 0 } }`}</style>
    </div>
  );
}

function Node({ state, progress, index }: { state: NodeState; progress?: number; index: number }) {
  const base = "relative grid size-7 place-items-center rounded-full text-xs font-semibold";
  if (state === "done") {
    return (
      <span className={`${base} node-pop bg-accent text-white`} style={{ animationDelay: `${index * 40}ms` }}>
        ✓
      </span>
    );
  }
  if (state === "failed") return <span className={`${base} bg-danger text-white`}>!</span>;
  if (state === "active") {
    return (
      <span className={`${base} bg-ink-0 text-accent`}>
        {progress !== undefined ? (
          // determinate ring for the real upload progress
          <span
            className="absolute inset-0 rounded-full"
            style={{
              background: `conic-gradient(var(--accent) ${progress * 360}deg, var(--line-strong) 0deg)`,
              mask: "radial-gradient(circle, transparent 9px, black 10px)",
              WebkitMask: "radial-gradient(circle, transparent 9px, black 10px)",
            }}
          />
        ) : (
          // spinning arc while the server encrypts
          <span
            className="ring-spin absolute inset-0 rounded-full border-2 border-accent-dim border-t-accent"
          />
        )}
        <span className="size-1.5 rounded-full bg-accent" />
      </span>
    );
  }
  return <span className={`${base} border-2 border-line-strong bg-ink-0`} />;
}
