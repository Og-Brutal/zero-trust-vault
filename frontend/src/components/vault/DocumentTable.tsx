"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@/components/AppHeader";
import { FileIcon } from "@/components/vault/FileIcon";
import { IntegrityCheck } from "@/components/vault/IntegrityCheck";
import { ApiError } from "@/lib/api";
import { ACCEPT, deleteDocument, downloadDocument, formatSize, timeAgo, uploadDocument, type Doc, type Role, type VerifyResult } from "@/lib/documents";

type RowState = { busy?: "download" | "delete" | "replace"; progress?: number; confirm?: boolean; error?: string; ok?: string };
type SortKey = "name" | "size" | "updated";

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
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "updated", dir: -1 });
  // Integrity checks: which rows are running one (value = run number, to allow re-runs) and their last result.
  const [checking, setChecking] = useState<Record<string, number>>({});
  const [verified, setVerified] = useState<Record<string, VerifyResult>>({});
  const recordResult = useCallback((id: string, r: VerifyResult) => setVerified((m) => ({ ...m, [id]: r })), []);

  const sorted = useMemo(() => {
    const val = (d: Doc) => (sort.key === "name" ? d.filename.toLowerCase() : sort.key === "size" ? d.size : d.updated_at);
    return [...docs].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * sort.dir);
  }, [docs, sort]);
  const largest = Math.max(1, ...docs.map((d) => d.size));

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "name" ? 1 : -1 }));
  }

  function onMenu(doc: Doc, action: MenuAction) {
    if (action === "replace") {
      replacing.current = doc;
      fileInput.current?.click();
    } else if (action === "share") onShare(doc);
    else set(doc.id, { confirm: true });
  }

  // Opening a row by hand shows its details only; the integrity check runs again only from the Verify button.
  function toggleRow(id: string, isOpen: boolean) {
    setChecking((m) => {
      if (!(id in m)) return m;
      const rest = { ...m };
      delete rest[id];
      return rest;
    });
    setOpen(isOpen ? null : id);
  }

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

  const header = (key: SortKey | null, label: string, extra = "") => (
    <th scope="col" className={`py-3 pr-3 font-normal ${extra}`} aria-sort={key && sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
      {key ? (
        <button
          type="button"
          onClick={() => toggleSort(key)}
          className={`group/h inline-flex items-center gap-1 transition-colors hover:text-fg ${sort.key === key ? "text-fg" : ""}`}
        >
          {label}
          <span
            aria-hidden
            className={`text-[10px] transition-all ${sort.key === key ? "opacity-100" : "opacity-0 group-hover/h:opacity-50"} ${
              sort.key === key && sort.dir === 1 ? "rotate-180" : ""
            }`}
          >
            ▼
          </span>
        </button>
      ) : (
        label
      )}
    </th>
  );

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
        <table className="w-full min-w-[50rem] border-collapse text-left text-sm">
          <thead className="bg-ink-1/50 text-fg-faint">
            <tr className="border-b border-line">
              {header("name", "Name", "pl-6")}
              {header(null, "Access")}
              {header("size", "Size")}
              {header("updated", "Updated")}
              <th scope="col" className="py-3 pr-5 text-right font-normal">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((d) => {
              const s = state[d.id] ?? {};
              const isOpen = open === d.id;
              const mine = d.my_role === "owner";
              const canEdit = mine || d.my_role === "editor";
              const tampered = verified[d.id] && !verified[d.id].ok;
              const menu: MenuItem[] = [
                ...(canEdit ? [{ id: "replace" as const, label: "Upload new version" }] : []),
                ...(mine ? [{ id: "share" as const, label: "Share" }] : []),
                ...(mine ? [{ id: "delete" as const, label: "Delete", danger: true }] : []),
              ];
              return (
                <Fragment key={d.id}>
                  <tr
                    className={`group relative border-t border-line transition-colors duration-200 first:border-t-0 ${
                      fresh === d.id ? "bg-accent-dim" : isOpen ? "bg-ink-1/70" : "hover:bg-ink-1/50"
                    }`}
                  >
                    <td className="relative py-3.5 pr-3 pl-6">
                      {/* accent bar on hover / open */}
                      <span
                        aria-hidden
                        className={`absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-accent transition-transform duration-200 ${
                          isOpen ? "scale-y-100" : "scale-y-0 group-hover:scale-y-100"
                        } ${tampered ? "bg-danger" : ""}`}
                      />
                      <button
                        type="button"
                        onClick={() => toggleRow(d.id, isOpen)}
                        aria-expanded={isOpen}
                        className="flex max-w-md items-center gap-3.5 text-left"
                      >
                        <span className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:-rotate-3">
                          <FileIcon filename={d.filename} size={38} />
                        </span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate font-medium transition-colors group-hover:text-accent" title={d.filename}>
                              {d.filename}
                            </span>
                            <span aria-hidden className={`text-[10px] text-fg-faint transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`}>
                              ▶
                            </span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-faint">
                            {mine ? (
                              d.shared_with ? (
                                <>Shared with {d.shared_with} {d.shared_with === 1 ? "person" : "people"}</>
                              ) : (
                                "Only you"
                              )
                            ) : (
                              <>
                                <Avatar name={d.owner_username} size="size-4" />
                                From {d.owner_username}
                              </>
                            )}
                            {tampered && (
                              <span className="ml-1.5 inline-flex items-center gap-1 font-medium text-danger">
                                <span className="size-1.5 rounded-full bg-current" />
                                Modified in storage
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="py-3.5 pr-3">
                      <RoleChip role={d.my_role} />
                    </td>
                    <td className="py-3.5 pr-3 whitespace-nowrap">
                      <span className="tabular-nums text-fg-muted">{formatSize(d.size)}</span>
                      <span aria-hidden className="mt-1.5 block h-1 w-16 overflow-hidden rounded-full bg-ink-3">
                        <span className="block h-full rounded-full bg-fg-faint/50" style={{ width: `${Math.max(6, (d.size / largest) * 100)}%` }} />
                      </span>
                    </td>
                    <td className="py-3.5 pr-3 whitespace-nowrap text-fg-muted" title={new Date(d.updated_at).toLocaleString()}>
                      {timeAgo(d.updated_at)}
                    </td>
                    <td className="py-3.5 pr-5 text-right whitespace-nowrap">
                      {s.busy === "replace" ? (
                        <span className="inline-flex items-center gap-2 text-fg-muted tabular-nums">
                          <span className="h-1.5 w-20 overflow-hidden rounded-full bg-ink-3">
                            <span className="block h-full rounded-full bg-accent transition-[width]" style={{ width: `${(s.progress ?? 0) * 100}%` }} />
                          </span>
                          {Math.round((s.progress ?? 0) * 100)}%
                        </span>
                      ) : s.confirm ? (
                        <span className="swap-in inline-flex items-center gap-3">
                          <span className="text-fg-muted">Delete for everyone?</span>
                          <button
                            type="button"
                            onClick={() => remove(d)}
                            className="rounded-full bg-danger px-3 py-1 text-xs font-medium text-white hover:opacity-90"
                          >
                            {s.busy === "delete" ? "Deleting…" : "Delete"}
                          </button>
                          <button type="button" onClick={() => set(d.id, {})} className="text-fg-muted hover:text-fg">
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => download(d)}
                            disabled={!!s.busy}
                            className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent hover:text-white disabled:opacity-50"
                          >
                            <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
                              <path d="M8 2.5v8M4.5 7l3.5 3.5L11.5 7M3 13.5h10" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                            {s.busy === "download" ? "Decrypting…" : "Download"}
                          </button>
                          <button
                            type="button"
                            onClick={() => verify(d)}
                            className="rounded-full px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:bg-ink-3 hover:text-fg"
                          >
                            Verify
                          </button>
                          {menu.length > 0 && <RowMenu label={d.filename} items={menu} onSelect={(action) => onMenu(d, action)} />}
                        </span>
                      )}
                    </td>
                  </tr>
                  {(isOpen || s.error || s.ok) && (
                    <tr className="bg-ink-1/70">
                      <td colSpan={5} className="px-6 pt-1 pb-5">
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

type MenuAction = "replace" | "share" | "delete";
type MenuItem = { id: MenuAction; label: string; danger?: boolean };

/** "⋯" button with a small menu. Positioned with `fixed` so the table's scroll container doesn't clip it. */
function RowMenu({ label, items, onSelect }: { label: string; items: MenuItem[]; onSelect: (action: MenuAction) => void }) {
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pos]);

  function toggle() {
    if (pos) return setPos(null);
    const r = btn.current!.getBoundingClientRect();
    setPos({ top: r.bottom + 6, right: window.innerWidth - r.right });
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={!!pos}
        aria-label={`More actions for ${label}`}
        className={`grid size-8 place-items-center rounded-full text-fg-muted transition-colors hover:bg-ink-3 hover:text-fg ${pos ? "bg-ink-3 text-fg" : ""}`}
      >
        <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
          <circle cx="3.5" cy="8" r="1.3" fill="currentColor" />
          <circle cx="8" cy="8" r="1.3" fill="currentColor" />
          <circle cx="12.5" cy="8" r="1.3" fill="currentColor" />
        </svg>
      </button>
      {pos && (
        <div
          ref={box}
          role="menu"
          className="swap-in fixed z-40 w-52 rounded-[var(--radius)] border border-line bg-ink-2 p-1.5 text-left shadow-xl"
          style={{ top: pos.top, right: pos.right }}
        >
          {items.map((it) => (
            <button
              key={it.id}
              role="menuitem"
              type="button"
              onClick={() => {
                setPos(null);
                onSelect(it.id);
              }}
              className={`block w-full rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-ink-1 ${it.danger ? "text-danger" : "text-fg"}`}
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function CopyValue({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="group flex items-start gap-2">
      <span className="flex flex-wrap gap-x-1.5 gap-y-1 font-mono text-xs text-fg">
        {(value.match(/.{1,8}/g) ?? []).map((c, i) => (
          <span key={i} className={i % 2 ? "text-fg-muted" : ""}>{c}</span>
        ))}
      </span>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        }}
        className="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-fg-faint opacity-0 transition hover:bg-ink-3 hover:text-fg group-hover:opacity-100 focus-visible:opacity-100"
      >
        {done ? "Copied" : "Copy"}
      </button>
    </span>
  );
}

function Details({ doc }: { doc: Doc }) {
  const facts: [string, React.ReactNode][] = [
    [
      "Owner",
      <span key="o" className="inline-flex items-center gap-2 text-fg">
        <Avatar name={doc.owner_username} size="size-5" />
        {doc.owner_username}
      </span>,
    ],
    ["Your access", <RoleChip key="r" role={doc.my_role} />],
    ["Type", <span key="t" className="text-fg">{doc.content_type}</span>],
    ["Uploaded", <span key="u" className="text-fg">{new Date(doc.created_at).toLocaleString()}</span>],
    ["Last changed", <span key="c" className="text-fg">{new Date(doc.updated_at).toLocaleString()}</span>],
  ];
  const steps = ["Own AES-256-GCM key", "Random file name on disk", "GCM tag checked on download", "SHA-256 compared", "New key per version"];
  return (
    <div className="swap-in grid gap-4 pt-3 pb-1 md:grid-cols-[1fr_17rem]">
      <div className="rounded-lg border border-line bg-ink-1/60 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="font-serif text-base text-fg">File details</p>
          <div className="flex gap-1.5 text-[11px]">
            <span className="rounded-full bg-accent/12 px-2 py-0.5 font-medium text-accent">AES-256-GCM</span>
            <span className="rounded-full bg-ink-3 px-2 py-0.5 text-fg-muted">{formatSize(doc.size)}</span>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {facts.map(([k, v], i) => (
            <div key={k} style={{ animationDelay: `${i * 40}ms` }} className="tile-in min-w-0 rounded-md border border-line bg-ink-2 px-3 py-2.5 shadow-[0_1px_0_rgba(28,30,34,0.03)] transition-colors hover:border-line-strong">
              <dt className="text-[11px] tracking-wide text-fg-faint uppercase">{k}</dt>
              <dd className="mt-1 truncate text-sm">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 grid gap-3 rounded-md bg-ink-2/70 p-3 ring-1 ring-line">
          <div>
            <p className="text-[11px] tracking-wide text-fg-faint uppercase">Document ID</p>
            <div className="mt-1"><CopyValue value={doc.id} /></div>
          </div>
          <div>
            <p className="text-[11px] tracking-wide text-fg-faint uppercase">SHA-256 fingerprint</p>
            <div className="mt-1"><CopyValue value={doc.sha256} /></div>
          </div>
        </div>
      </div>
      <div className="relative overflow-hidden rounded-lg border border-accent/25 bg-gradient-to-br from-accent/[0.07] to-ink-2 p-4">
        <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-accent" />
        <p className="flex items-center gap-2 font-medium text-fg">
          <svg viewBox="0 0 16 16" className="size-4 text-accent" aria-hidden>
            <rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          How this file is stored
        </p>
        <ul className="mt-3 space-y-2 text-sm text-fg-muted">
          {steps.map((s) => (
            <li key={s} className="flex items-center gap-2 rounded px-1 py-0.5 transition-colors hover:bg-ink-1/70 hover:text-fg">
              <span className="grid size-4 place-items-center rounded-full bg-accent/15 text-[10px] text-accent">✓</span>
              {s}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
