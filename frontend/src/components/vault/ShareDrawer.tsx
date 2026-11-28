"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Avatar } from "@/components/AppHeader";
import { RoleChip } from "@/components/vault/DocumentTable";
import { ApiError } from "@/lib/api";
import { listPermissions, revokeAccess, shareDocument, type Doc, type Grant } from "@/lib/documents";

const ROLES = [
  { id: "viewer", label: "Viewer", note: "Can open and download." },
  { id: "editor", label: "Editor", note: "Can also upload a new version. Can't share or delete." },
] as const;

const EXPIRY = [
  { days: null, label: "No end date" },
  { days: 1, label: "1 day" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
] as const;

/** Side panel where the owner sees who has access, adds people and removes them. */
export function ShareDrawer({ doc, onClose, onCountChange }: { doc: Doc | null; onClose: () => void; onCountChange: (id: string, n: number) => void }) {
  const [shown, setShown] = useState<Doc | null>(doc);
  const [grants, setGrants] = useState<Grant[] | null>(null);
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<"viewer" | "editor">("viewer");
  const [days, setDays] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const open = doc !== null;

  // Opening for a new document: reset the form (done during render, React's recommended
  // way to adjust state on a prop change). `shown` also keeps the last document visible
  // while the panel slides out.
  if (doc && doc !== shown) {
    setShown(doc);
    setGrants(null);
    setError(null);
    setNotice(null);
    setUsername("");
    setConfirm(null);
  }

  useEffect(() => {
    if (!doc) return;
    let alive = true;
    listPermissions(doc.id)
      .then((g) => alive && setGrants(g))
      .catch((e) => alive && setError(e instanceof ApiError ? e.message : "Couldn't load who has access."));
    const t = setTimeout(() => input.current?.focus(), 250);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      alive = false;
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [doc, onClose]);

  const others = grants?.filter((g) => g.role !== "owner") ?? [];

  async function onShare(e: FormEvent) {
    e.preventDefault();
    if (!shown || !username.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const g = await shareDocument(shown.id, username.trim().toLowerCase(), role, days);
      const next = [...(grants ?? []).filter((x) => x.user_id !== g.user_id), g];
      setGrants(next);
      onCountChange(shown.id, next.length - 1);
      setNotice(`${g.username} can now ${g.role === "editor" ? "edit" : "view"} this document.`);
      setUsername("");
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
        className={`absolute top-0 right-0 flex h-full w-full max-w-md flex-col border-l border-line bg-ink-0 shadow-2xl transition-transform duration-300 ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
        style={{ transitionTimingFunction: "var(--ease)" }}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
          <div className="min-w-0">
            <p className="text-sm text-fg-faint">Share</p>
            <h2 id="share-title" className="serif truncate text-2xl font-medium" title={shown?.filename}>
              {shown?.filename}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="mt-1 text-fg-faint hover:text-fg" aria-label="Close">
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <form onSubmit={onShare} className="space-y-5">
            <label className="block">
              <span className="text-sm font-medium">Add a person</span>
              <input
                ref={input}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Their username"
                autoComplete="off"
                className="mt-1.5 w-full rounded-md border border-line-strong bg-ink-2 px-3 py-2.5 outline-none placeholder:text-fg-faint focus:border-accent focus:ring-3 focus:ring-accent-dim"
              />
            </label>

            <fieldset>
              <legend className="text-sm font-medium">Access</legend>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {ROLES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRole(r.id)}
                    aria-pressed={role === r.id}
                    className={`rounded-md border px-3 py-2.5 text-left transition-all ${
                      role === r.id ? "border-accent bg-accent-dim ring-1 ring-accent" : "border-line-strong bg-ink-2 hover:border-fg-faint"
                    }`}
                  >
                    <span className="block text-sm font-medium">{r.label}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-fg-muted">{r.note}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="text-sm font-medium">Access ends</legend>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {EXPIRY.map((x) => (
                  <button
                    key={x.label}
                    type="button"
                    onClick={() => setDays(x.days)}
                    aria-pressed={days === x.days}
                    className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                      days === x.days ? "border-accent bg-accent text-white" : "border-line-strong text-fg-muted hover:text-fg"
                    }`}
                  >
                    {x.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <button type="submit" disabled={busy || !username.trim()} className="btn btn-primary w-full justify-center disabled:opacity-50">
              {busy ? "Sharing…" : "Share"}
            </button>
          </form>

          <div aria-live="polite" className="mt-4 min-h-6">
            {error && <p className="swap-in rounded-md border border-danger/30 bg-danger-dim px-3 py-2 text-sm text-danger">{error}</p>}
            {notice && !error && <p className="swap-in text-sm text-accent">{notice}</p>}
          </div>

          <h3 className="mt-6 text-sm font-medium">People with access</h3>
          <ul className="mt-3 divide-y divide-line">
            {grants === null && !error && <li className="h-12 animate-pulse rounded bg-ink-1" />}
            {grants?.map((g) => (
              <li key={g.user_id} className="swap-in flex items-center gap-3 py-3">
                <Avatar name={g.username} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {g.username}
                    {g.role === "owner" && <span className="font-normal text-fg-faint"> (you)</span>}
                  </p>
                  <p className="text-xs text-fg-faint">
                    {g.role === "owner"
                      ? "Owner"
                      : g.expires_at
                        ? `Until ${new Date(g.expires_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`
                        : "No end date"}
                  </p>
                </div>
                <RoleChip role={g.role} />
                {g.role !== "owner" &&
                  (confirm === g.user_id ? (
                    <span className="flex items-center gap-2 text-sm">
                      <button type="button" onClick={() => onRevoke(g)} className="font-medium text-danger hover:underline">
                        Remove
                      </button>
                      <button type="button" onClick={() => setConfirm(null)} className="text-fg-muted hover:text-fg">
                        Keep
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirm(g.user_id)}
                      className="text-sm text-fg-faint hover:text-danger"
                      aria-label={`Remove ${g.username}'s access`}
                    >
                      Remove
                    </button>
                  ))}
              </li>
            ))}
          </ul>
          {grants && others.length === 0 && <p className="mt-2 text-sm text-fg-faint">Only you can see this document.</p>}
        </div>

        <p className="border-t border-line bg-ink-1 px-6 py-4 text-xs leading-relaxed text-fg-muted">
          Removing someone takes effect on their very next request. We can&apos;t take back a copy they already downloaded.
        </p>
      </aside>
    </div>
  );
}
