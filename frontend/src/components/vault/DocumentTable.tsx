"use client";

import { Fragment, useCallback, useRef, useState } from "react";
import { Avatar } from "@/components/AppHeader";
import { IntegrityCheck } from "@/components/vault/IntegrityCheck";
import { ApiError } from "@/lib/api";
import {
  ACCEPT,
  deleteDocument,
  downloadDocument,
  extOf,
  formatSize,
  timeAgo,
  uploadDocument,
  type Doc,
  type Role,
  type VerifyResult,
} from "@/lib/documents";

type RowState = { busy?: "download" | "delete" | "replace"; progress?: number; confirm?: boolean; error?: string; ok?: string };

export const ROLE_STYLE: Record<Role, string> = {
  owner: "bg-accent-dim text-accent",
  editor: "bg-[#2d4a73]/10 text-[#2d4a73]",
  viewer: "bg-ink-3 text-fg-muted",
};

export function RoleChip({ role }: { role: Role }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${ROLE_STYLE[role]}`}>{role}</span>;
}

/** Document list. What each row offers depends on your role; the server enforces the same rules. */
export function DocumentTable({
  docs,
  fresh,
  onDeleted,
  onChanged,
  onShare,
}: {
  docs: Doc[];
  fresh: string | null;
  onDeleted: (id: string) => void;
  onChanged: (doc: Doc) => void;
  onShare: (doc: Doc) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [state, setState] = useState<Record<string, RowState>>({});
  const set = (id: string, s: RowState) => setState((m) => ({ ...m, [id]: s }));
  const fileInput = useRef<HTMLInputElement>(null);
  const replacing = useRef<Doc | null>(null);
  // Integrity checks: which rows are running one (value = run number, to allow re-runs) and their last result.
  const [checking, setChecking] = useState<Record<string, number>>({});
  const [verified, setVerified] = useState<Record<string, VerifyResult>>({});
  const recordResult = useCallback((id: string, r: VerifyResult) => setVerified((m) => ({ ...m, [id]: r })), []);

  function verify(doc: Doc) {
    setChecking((m) => ({ ...m, [doc.id]: (m[doc.id] ?? 0) + 1 }));
    setOpen(doc.id);
  }

  async function download(doc: Doc) {
    set(doc.id, { busy: "download" });
    try {
      await downloadDocument(doc);
      set(doc.id, { ok: "Decrypted, integrity check passed." });
      setTimeout(() => set(doc.id, {}), 3000);
    } catch (e) {
      const msg =
        e instanceof ApiError && e.status === 409
          ? "Integrity check failed: this file was changed in storage, so the server refused to return it."
          : e instanceof ApiError && e.status === 404
            ? "You no longer have access to this document."
            : e instanceof ApiError
              ? e.message
              : "Download failed.";
      set(doc.id, { error: msg });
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

  async function replaceWith(doc: Doc, file: File) {
    set(doc.id, { busy: "replace", progress: 0 });
    try {
      const updated = await uploadDocument(file, (f) => set(doc.id, { busy: "replace", progress: f }), doc.id);
      onChanged(updated);
      set(doc.id, { ok: "New version saved and encrypted with a new key." });
      setTimeout(() => set(doc.id, {}), 3500);
    } catch (e) {
      set(doc.id, { error: e instanceof ApiError ? e.message : "Couldn't upload the new version." });
    }
  }

  return (
    <div className="panel overflow-hidden">
      <input
        ref={fileInput}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && replacing.current) replaceWith(replacing.current, f);
          e.target.value = "";
        }}
      />
      <div className="scroll-x overflow-x-auto">
        <table className="w-full min-w-[48rem] border-collapse text-left text-sm">
          <thead className="text-fg-faint">
            <tr className="border-b border-line">
              <th scope="col" className="py-3 pr-3 pl-5 font-normal">Name</th>
              <th scope="col" className="py-3 pr-3 font-normal">Access</th>
              <th scope="col" className="py-3 pr-3 font-normal">Size</th>
              <th scope="col" className="py-3 pr-3 font-normal">Updated</th>
              <th scope="col" className="py-3 pr-5 text-right font-normal">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {docs.map((d) => {
              const s = state[d.id] ?? {};
              const isOpen = open === d.id;
              const mine = d.my_role === "owner";
              return (
                <Fragment key={d.id}>
                  <tr
                    className={`group border-t border-line transition-colors first:border-t-0 hover:bg-ink-1/60 ${isOpen ? "bg-ink-1/60" : ""} ${
                      fresh === d.id ? "bg-accent-dim" : ""
                    }`}
                  >
                    <td className="py-3 pr-3 pl-5">
                      <button
                        type="button"
                        onClick={() => setOpen(isOpen ? null : d.id)}
                        aria-expanded={isOpen}
                        className="flex max-w-sm items-center gap-3 text-left"
                      >
                        <span className="grid h-9 w-8 shrink-0 place-items-center rounded-[4px] border border-line-strong bg-ink-0 text-[9px] font-semibold tracking-wide text-fg-muted">
                          {extOf(d.filename)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium group-hover:text-accent" title={d.filename}>
                            {d.filename}
                          </span>
                          <span className="block text-xs text-fg-faint">
                            {mine ? (d.shared_with ? `Shared with ${d.shared_with} ${d.shared_with === 1 ? "person" : "people"}` : "Only you") : `From ${d.owner_username}`}
                            {verified[d.id] && (
                              <span className={`ml-2 inline-flex items-center gap-1 ${verified[d.id].ok ? "text-accent" : "font-medium text-danger"}`}>
                                <span className="size-1.5 rounded-full bg-current" />
                                {verified[d.id].ok ? `Verified ${timeAgo(verified[d.id].checked_at)}` : "Modified in storage"}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="py-3 pr-3">
                      <RoleChip role={d.my_role} />
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap text-fg-muted tabular-nums">{formatSize(d.size)}</td>
                    <td className="py-3 pr-3 whitespace-nowrap text-fg-muted">{timeAgo(d.updated_at)}</td>
                    <td className="py-3 pr-5 text-right whitespace-nowrap">
                      {s.busy === "replace" ? (
                        <span className="text-fg-muted tabular-nums">Uploading {Math.round((s.progress ?? 0) * 100)}%…</span>
                      ) : s.confirm ? (
                        <span className="inline-flex items-center gap-3">
                          <span className="text-fg-muted">Delete for everyone?</span>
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
                          <button type="button" onClick={() => verify(d)} className="text-fg-muted hover:text-fg">
                            Verify
                          </button>
                          {(d.my_role === "owner" || d.my_role === "editor") && (
                            <button
                              type="button"
                              onClick={() => {
                                replacing.current = d;
                                fileInput.current?.click();
                              }}
                              className="text-fg-muted hover:text-fg"
                            >
                              Replace
                            </button>
                          )}
                          {mine && (
                            <>
                              <button type="button" onClick={() => onShare(d)} className="text-fg-muted hover:text-fg">
                                Share
                              </button>
                              <button type="button" onClick={() => set(d.id, { confirm: true })} className="text-fg-muted hover:text-danger">
                                Delete
                              </button>
                            </>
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
                        {s.ok && <p className="swap-in mb-1 text-accent">{s.ok}</p>}
                        {isOpen && checking[d.id] && (
                          <div className="mb-4">
                            <IntegrityCheck key={checking[d.id]} doc={d} onResult={recordResult} />
                          </div>
                        )}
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
    [
      "Owner",
      <span key="o" className="inline-flex items-center gap-2">
        <Avatar name={doc.owner_username} size="size-5" />
        {doc.owner_username}
      </span>,
    ],
    ["Your access", <RoleChip key="r" role={doc.my_role} />],
    ["Type", doc.content_type],
    ["Uploaded", new Date(doc.created_at).toLocaleString()],
    ["Last changed", new Date(doc.updated_at).toLocaleString()],
    ["Document ID", <span key="id" className="font-mono text-xs">{doc.id}</span>],
    ["SHA-256", <span key="sha" className="font-mono text-xs break-all">{doc.sha256}</span>],
  ];
  return (
    <div className="swap-in grid gap-6 pt-2 md:grid-cols-[1fr_18rem]">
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
          and compare the SHA-256 above. Every new version gets a new key.
        </p>
      </div>
    </div>
  );
}
