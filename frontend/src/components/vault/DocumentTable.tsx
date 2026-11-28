"use client";

import { Fragment, useState } from "react";
import { ApiError } from "@/lib/api";
import { deleteDocument, downloadDocument, extOf, formatSize, timeAgo, type Doc } from "@/lib/documents";

type RowState = { busy?: "download" | "delete"; confirm?: boolean; error?: string; ok?: string };

/** Document list as a table. Click a row for details. */
export function DocumentTable({ docs, fresh, onDeleted }: { docs: Doc[]; fresh: string | null; onDeleted: (id: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [state, setState] = useState<Record<string, RowState>>({});
  const set = (id: string, s: RowState) => setState((m) => ({ ...m, [id]: s }));

  async function download(doc: Doc) {
    set(doc.id, { busy: "download" });
    try {
      await downloadDocument(doc);
      set(doc.id, { ok: "Decrypted, integrity check passed." });
    } catch (e) {
      const msg =
        e instanceof ApiError && e.status === 409
          ? "Integrity check failed: this file was changed in storage, so the server refused to return it."
          : e instanceof ApiError
            ? e.message
            : "Download failed.";
      set(doc.id, { error: msg });
      setOpen(doc.id);
    }
  }

  async function remove(doc: Doc) {
    set(doc.id, { busy: "delete" });
    try {
      await deleteDocument(doc.id);
      onDeleted(doc.id);
    } catch (e) {
      set(doc.id, { error: e instanceof ApiError ? e.message : "Delete failed." });
    }
  }

  return (
    <div className="panel overflow-hidden">
      <div className="scroll-x overflow-x-auto">
        <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
          <thead className="text-fg-faint">
            <tr className="border-b border-line">
              <th scope="col" className="py-3 pr-3 pl-5 font-normal">Name</th>
              <th scope="col" className="py-3 pr-3 font-normal">Size</th>
              <th scope="col" className="py-3 pr-3 font-normal">Uploaded</th>
              <th scope="col" className="py-3 pr-3 font-normal">SHA-256</th>
              <th scope="col" className="py-3 pr-5 text-right font-normal">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {docs.map((d) => {
              const s = state[d.id] ?? {};
              const isOpen = open === d.id;
              return (
                <Fragment key={d.id}>
                  <tr
                    className={`group border-t border-line transition-colors first:border-t-0 hover:bg-ink-1/60 ${isOpen ? "bg-ink-1/60" : ""} ${
                      fresh === d.id ? "animate-[swap-in_0.5s_var(--ease)] bg-accent-dim" : ""
                    }`}
                  >
                    <td className="py-3 pr-3 pl-5">
                      <button
                        type="button"
                        onClick={() => setOpen(isOpen ? null : d.id)}
                        aria-expanded={isOpen}
                        className="flex max-w-xs items-center gap-3 text-left"
                      >
                        <span className="grid h-9 w-8 shrink-0 place-items-center rounded-[4px] border border-line-strong bg-ink-0 text-[9px] font-semibold tracking-wide text-fg-muted">
                          {extOf(d.filename)}
                        </span>
                        <span className="truncate font-medium group-hover:text-accent" title={d.filename}>
                          {d.filename}
                        </span>
                      </button>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap text-fg-muted tabular-nums">{formatSize(d.size)}</td>
                    <td className="py-3 pr-3 whitespace-nowrap text-fg-muted">{timeAgo(d.created_at)}</td>
                    <td className="py-3 pr-3 font-mono text-xs text-fg-faint">{d.sha256.slice(0, 12)}</td>
                    <td className="py-3 pr-5 text-right whitespace-nowrap">
                      {s.confirm ? (
                        <span className="inline-flex items-center gap-3">
                          <span className="text-fg-muted">Delete for good?</span>
                          <button type="button" onClick={() => remove(d)} className="font-medium text-danger hover:underline">
                            {s.busy === "delete" ? "Deleting…" : "Delete"}
                          </button>
                          <button type="button" onClick={() => set(d.id, {})} className="text-fg-muted hover:text-fg">
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-4">
                          <button
                            type="button"
                            onClick={() => download(d)}
                            disabled={!!s.busy}
                            className="font-medium text-accent hover:underline disabled:opacity-50"
                          >
                            {s.busy === "download" ? "Decrypting…" : "Download"}
                          </button>
                          {d.my_role === "owner" && (
                            <button type="button" onClick={() => set(d.id, { confirm: true })} className="text-fg-muted hover:text-danger">
                              Delete
                            </button>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                  {(isOpen || s.error || s.ok) && (
                    <tr className="bg-ink-1/60">
                      <td colSpan={5} className="px-5 pt-1 pb-5">
                        {s.error && (
                          <p role="alert" className="swap-in mb-3 rounded-md border border-danger/30 bg-danger-dim px-3 py-2 text-danger">
                            {s.error}
                          </p>
                        )}
                        {s.ok && !isOpen && <p className="swap-in text-accent">{s.ok}</p>}
                        {isOpen && <Details doc={d} />}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Details({ doc }: { doc: Doc }) {
  const rows: [string, React.ReactNode][] = [
    ["Owner", doc.owner_username],
    ["Your access", doc.my_role],
    ["Type", doc.content_type],
    ["Uploaded", new Date(doc.created_at).toLocaleString()],
    ["Document ID", <span key="id" className="font-mono text-xs">{doc.id}</span>],
    ["SHA-256", <span key="sha" className="font-mono text-xs break-all">{doc.sha256}</span>],
  ];
  return (
    <div className="swap-in grid gap-6 md:grid-cols-[1fr_18rem]">
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[8rem_1fr]">
        {rows.map(([k, v]) => (
          <Fragment key={k}>
            <dt className="text-fg-faint">{k}</dt>
            <dd className="text-fg-muted">{v}</dd>
          </Fragment>
        ))}
      </dl>
      <div className="rounded-md border border-line bg-ink-2 p-4 text-fg-muted">
        <p className="font-medium text-fg">How this file is stored</p>
        <p className="mt-1.5 leading-relaxed">
          Encrypted with AES-256-GCM using its own key, under a random file name. On every download we check the GCM tag
          and compare the SHA-256 above.
        </p>
      </div>
    </div>
  );
}
