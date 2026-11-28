"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Avatar } from "@/components/AppHeader";
import { RoleChip } from "@/components/vault/DocumentTable";
import { FileIcon, kindColors } from "@/components/vault/FileIcon";
import { ApiError } from "@/lib/api";
import { formatSize, listPermissions, revokeAccess, shareDocument, type Doc, type Grant } from "@/lib/documents";

const ROLES = [
  { id: "viewer", label: "Viewer", help: "Can open, download and verify the file." },
  { id: "editor", label: "Editor", help: "Can also upload a new version. Can't share or delete." },
] as const;

function daysLeft(iso: string): string {
  const d = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  return d <= 1 ? "Access ends today" : `Access ends in ${d} days`;
}

const chevron = {
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%236b6e75' stroke-width='1.5'/%3E%3C/svg%3E\")",
};

/** Side panel where the owner sees who has access, adds people and removes them. */
export function ShareDrawer({ doc, onClose, onCountChange }: { doc: Doc | null; onClose: () => void; onCountChange: (id: string, n: number) => void }) {
  const [shown, setShown] = useState<Doc | null>(doc);
  const [grants, setGrants] = useState<Grant[] | null>(null);
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<"viewer" | "editor">("viewer");
  const [days, setDays] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false); // brief "Shared" state on the button
  const [justShared, setJustShared] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const open = doc !== null;

  // Opening for a new document: reset the form (adjusting state on a prop change, during render).
  // `shown` also keeps the last document visible while the panel slides out.
  if (doc && doc !== shown) {
    setShown(doc);
    setGrants(null);
    setError(null);
    setNotice(null);
    setUsername("");
    setConfirm(null);
    setJustShared(null);
    setDone(false);
  }

  useEffect(() => {
    if (!doc) return;
    let alive = true;
    listPermissions(doc.id)
      .then((g) => alive && setGrants(g))
      .catch((e) => alive && setError(e instanceof ApiError ? e.message : "Couldn't load who has access."));
    const t = setTimeout(() => input.current?.focus(), 350);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      alive = false;
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [doc, onClose]);

  const others = grants?.filter((g) => g.role !== "owner") ?? [];
  const typed = username.trim().toLowerCase();
  const tone = shown ? kindColors(shown.filename) : { color: "var(--accent)", tint: "var(--ink-2)" };

  async function onShare(e: FormEvent) {
    e.preventDefault();
    if (!shown || !typed) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const g = await shareDocument(shown.id, typed, role, days ? Number(days) : null);
      const next = [...(grants ?? []).filter((x) => x.user_id !== g.user_id), g];
      setGrants(next);
      onCountChange(shown.id, next.length - 1);
      setNotice(`${g.username} can now ${g.role === "editor" ? "edit" : "view"} this file.`);
      setJustShared(g.user_id);
      setUsername("");
      setDone(true);
      setTimeout(() => setDone(false), 1400);
      setTimeout(() => setJustShared((j) => (j === g.user_id ? null : j)), 1800);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't share.");
    } finally {
      setBusy(false);
    }
  }

  async function onRevoke(g: Grant) {
    if (!shown) return;
    try {
      await revokeAccess(shown.id, g.user_id);
      const next = (grants ?? []).filter((x) => x.user_id !== g.user_id);
      setGrants(next);
      onCountChange(shown.id, next.length - 1);
      setNotice(`${g.username} no longer has access.`);
      setConfirm(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't remove access.");
    }
  }

  return (
    <div className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-[#1c1e22]/25 backdrop-blur-[2px] transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        className={`absolute top-0 right-0 flex h-full w-full max-w-md flex-col bg-ink-0 shadow-[-20px_0_60px_-20px_rgba(0,0,0,0.25)] transition-transform duration-500 ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
        style={{ transitionTimingFunction: "var(--ease)" }}
      >
        {/* Header, tinted in the file type's colour */}
        <div className="relative overflow-hidden border-b border-line px-6 pt-6 pb-5" style={{ background: tone.tint }}>
          <span aria-hidden className="absolute -top-10 -right-8 size-36 rounded-full opacity-[0.07]" style={{ background: tone.color }} />
          <div className="relative flex items-center gap-4">
            {shown && (
              <span key={shown.id + String(open)} className="node-pop rounded-xl bg-ink-2/80 p-2 shadow-sm">
                <FileIcon filename={shown.filename} size={38} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium" style={{ color: tone.color }}>
                Share file
              </p>
              <h2 id="share-title" className="serif mt-0.5 truncate text-xl font-medium" title={shown?.filename}>
                {shown?.filename}
              </h2>
              {shown && (
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-muted">
                  <svg viewBox="0 0 16 16" className="size-3" aria-hidden>
                    <rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                  {formatSize(shown.size)} · encrypted
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="grid size-8 shrink-0 place-items-center self-start rounded-full text-fg-muted transition-all hover:rotate-90 hover:bg-ink-2 hover:text-fg"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        <div key={String(open)} className="flex-1 overflow-y-auto px-6 py-6">
          {/* Invite */}
          <form onSubmit={onShare} className="rise">
            <label htmlFor="share-user" className="text-sm font-medium">
              Share with
            </label>
            <div className="mt-2 flex items-center rounded-xl border border-line-strong bg-ink-2 shadow-sm transition-all focus-within:shadow-[0_0_0_4px_var(--accent-dim)]">
              <span className="grid w-11 shrink-0 place-items-center">
                {typed ? <Avatar key={typed.slice(0, 2)} name={typed} size="size-7 node-pop" /> : <span className="text-fg-faint">@</span>}
              </span>
              <input
                id="share-user"
                ref={input}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter a username"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="min-w-0 flex-1 bg-transparent py-3 pr-3 text-sm !outline-none placeholder:text-fg-faint focus:!outline-none focus:!ring-0 focus:!border-0 focus:!shadow-none"
              />
            </div>

            {/* Role: small two-option switch with a sliding thumb */}
            <div className="mt-4 flex items-center justify-between gap-4">
              <span className="text-sm text-fg-muted">Permission</span>
              <div role="radiogroup" aria-label="Permission" className="relative grid grid-cols-2 rounded-full bg-ink-1 p-1 text-sm">
                <span
                  aria-hidden
                  className="absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-ink-2 shadow-sm ring-1 ring-line transition-transform duration-300"
                  style={{ transform: role === "editor" ? "translateX(100%)" : "none", transitionTimingFunction: "var(--ease)" }}
                />
                {ROLES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    role="radio"
                    aria-checked={role === r.id}
                    onClick={() => setRole(r.id)}
                    className={`relative rounded-full px-4 py-1.5 transition-colors ${role === r.id ? "font-medium text-accent" : "text-fg-muted hover:text-fg"}`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
            <p key={role} className="swap-in mt-2 text-right text-xs text-fg-faint">
              {ROLES.find((r) => r.id === role)!.help}
            </p>

            <div className="mt-4 flex items-center justify-between gap-4">
              <label htmlFor="share-expiry" className="text-sm text-fg-muted">
                Access ends
              </label>
              <select
                id="share-expiry"
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="appearance-none rounded-full border border-line-strong bg-ink-2 bg-[length:10px] bg-[right_0.8rem_center] bg-no-repeat py-1.5 pr-8 pl-4 text-sm outline-none transition-colors hover:border-fg-faint focus:border-accent focus-visible:outline-none"
                style={chevron}
              >
                <option value="">Never</option>
                <option value="1">In 1 day</option>
                <option value="7">In 7 days</option>
                <option value="30">In 30 days</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={busy || !typed}
              className={`btn mt-6 w-full justify-center rounded-xl! py-3! transition-all disabled:opacity-50 ${done ? "bg-accent-strong text-white" : "btn-primary"}`}
            >
              {busy ? (
                <>
                  <span className="ring-spin size-4 rounded-full border-2 border-white/40 border-t-white" />
                  Sharing…
                </>
              ) : done ? (
                <span className="node-pop">✓ Shared</span>
              ) : typed ? (
                <>
                  Share with <span className="font-semibold">@{typed}</span>
                </>
              ) : (
                "Share"
              )}
            </button>

            <div aria-live="polite" className="mt-3 min-h-5 text-center">
              {error && <p className="swap-in rounded-lg border border-danger/30 bg-danger-dim px-3 py-2 text-left text-sm text-danger">{error}</p>}
              {notice && !error && <p className="swap-in text-sm text-accent">{notice}</p>}
            </div>
          </form>

          {/* People */}
          <section className="rise mt-5" style={{ animationDelay: "80ms" }}>
            <div className="flex items-baseline justify-between border-b border-line pb-2">
              <h3 className="text-sm font-medium">People with access</h3>
              {grants && <span className="text-xs text-fg-faint tabular-nums">{grants.length}</span>}
            </div>

            <ul className="mt-2">
              {grants === null && !error && (
                <li className="space-y-2 py-2">
                  <div className="h-11 animate-pulse rounded-lg bg-ink-1" />
                  <div className="h-11 animate-pulse rounded-lg bg-ink-1" />
                </li>
              )}
              {grants?.map((g, i) => (
                <li
                  key={g.user_id}
                  className={`group rise -mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-ink-1 ${justShared === g.user_id ? "glow" : ""}`}
                  style={{ animationDelay: `${120 + i * 50}ms` }}
                >
                  <span className="relative">
                    <Avatar name={g.username} size="size-9" />
                    {g.role === "owner" && (
                      <span aria-hidden className="absolute -right-0.5 -bottom-0.5 grid size-4 place-items-center rounded-full bg-accent text-[9px] text-white ring-2 ring-ink-0">
                        ★
                      </span>
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {g.username}
                      {g.role === "owner" && <span className="font-normal text-fg-faint"> (you)</span>}
                    </p>
                    <p className="text-xs text-fg-faint">
                      {g.role === "owner" ? "Owner" : g.expires_at ? daysLeft(g.expires_at) : "No end date"}
                    </p>
                  </div>
                  {confirm === g.user_id ? (
                    <span className="swap-in flex items-center gap-2 text-sm">
                      <button type="button" onClick={() => onRevoke(g)} className="rounded-full bg-danger px-3 py-1 text-xs font-medium text-white hover:opacity-90">
                        Remove
                      </button>
                      <button type="button" onClick={() => setConfirm(null)} className="text-xs text-fg-muted hover:text-fg">
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <>
                      <RoleChip role={g.role} />
                      {g.role !== "owner" && (
                        <button
                          type="button"
                          onClick={() => setConfirm(g.user_id)}
                          className="rounded-full px-2 py-1 text-xs text-fg-faint opacity-70 transition-all group-hover:opacity-100 hover:bg-danger-dim hover:text-danger focus-visible:opacity-100"
                          aria-label={`Remove ${g.username}'s access`}
                        >
                          Remove
                        </button>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>

            {grants && others.length === 0 && (
              <div className="swap-in mt-3 flex items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-4">
                <span aria-hidden className="grid size-9 place-items-center rounded-full border-2 border-dashed border-line-strong text-fg-faint">
                  +
                </span>
                <p className="text-sm text-fg-muted">Only you can open this file. Add someone above to share it.</p>
              </div>
            )}
          </section>
        </div>

        <p className="flex items-start gap-2.5 border-t border-line bg-ink-1 px-6 py-4 text-xs leading-relaxed text-fg-muted">
          <svg viewBox="0 0 16 16" className="mt-0.5 size-3.5 shrink-0 text-fg-faint" aria-hidden>
            <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
            <path d="M8 7v4M8 5h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          Removing someone works on their next request. Copies they already downloaded can&apos;t be taken back.
        </p>
      </aside>
    </div>
  );
}
