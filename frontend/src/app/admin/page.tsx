"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminTabs } from "@/components/AdminTabs";
import { AppHeader, Avatar } from "@/components/AppHeader";
import { ApiError } from "@/lib/api";
import { listUsers, setUserActive, type AdminUser } from "@/lib/admin";
import { useAuth } from "@/lib/auth";

export default function AdminPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const leaving = useRef(false);
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<"all" | "active" | "disabled">("all");

  // UX only: non-admins are sent away, but /admin/* on the API returns 403 for them anyway.
  useEffect(() => {
    if (leaving.current || loading) return;
    if (!user) router.replace("/login");
    else if (user.role !== "admin") router.replace("/vault");
  }, [loading, user, router]);

  const load = useCallback(() => {
    listUsers()
      .then(setUsers)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Couldn't load users."));
  }, []);

  useEffect(() => {
    if (user?.role === "admin") load();
  }, [user, load]);

  if (loading || !user || user.role !== "admin") {
    return <div className="grid min-h-screen place-items-center text-fg-faint">Loading…</div>;
  }

  async function toggle(u: AdminUser) {
    setBusy(u.id);
    setError(null);
    try {
      const updated = await setUserActive(u.id, !u.is_active);
      setUsers((xs) => (xs ?? []).map((x) => (x.id === u.id ? updated : x)));
      setConfirm(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That didn't work.");
    } finally {
      setBusy(null);
    }
  }

  const active = users?.filter((u) => u.is_active).length ?? 0;
  const total = users?.length ?? 0;
  const mostFiles = Math.max(1, ...(users ?? []).map((u) => u.documents));
  const visible = (users ?? []).filter(
    (u) =>
      u.username.toLowerCase().includes(query.trim().toLowerCase()) &&
      (show === "all" || (show === "active") === u.is_active),
  );

  return (
    <div className="min-h-screen">
      <AppHeader onSigningOut={() => (leaving.current = true)} />

      <main className="mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-8">
        <div className="mb-10">
          <AdminTabs />
        </div>
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="text-fg-muted">Administration</p>
            <h1 className="serif mt-1 text-5xl font-medium">Accounts</h1>
          </div>
          <p className="text-sm leading-relaxed text-fg-muted lg:col-span-5">
            Admins can disable accounts and read the audit log. They can&apos;t open anyone&apos;s documents: a file has to
            be shared with an admin like with anyone else.
          </p>
        </div>

        {users && (
          <dl className="mt-10 grid gap-3 sm:grid-cols-3">
            {[
              { k: "Accounts", v: total, note: "registered", bar: 1, tone: "bg-fg-faint" },
              { k: "Active", v: active, note: "can sign in", bar: total ? active / total : 0, tone: "bg-accent" },
              { k: "Disabled", v: total - active, note: "blocked", bar: total ? (total - active) / total : 0, tone: "bg-danger" },
            ].map((c, i) => (
              <div key={c.k} style={{ animationDelay: `${i * 60}ms` }} className="tile-in panel p-5 transition-transform hover:-translate-y-0.5">
                <dt className="flex items-center justify-between text-sm text-fg-faint">
                  {c.k}
                  <span className="text-xs">{c.note}</span>
                </dt>
                <dd className="serif mt-2 text-4xl tabular-nums">{c.v}</dd>
                <div className="mt-4 h-1 overflow-hidden rounded-full bg-ink-3">
                  <div className={`h-full rounded-full ${c.tone} transition-[width] duration-700`} style={{ width: `${c.bar * 100}%` }} />
                </div>
              </div>
            ))}
          </dl>
        )}

        {users && (
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <div className="flex rounded-lg border border-line bg-ink-1 p-1 text-sm">
              {(["all", "active", "disabled"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setShow(f)}
                  className={`rounded-md px-3 py-1.5 capitalize transition-all ${show === f ? "bg-ink-2 font-medium text-fg shadow-sm" : "text-fg-muted hover:text-fg"}`}
                >
                  {f}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 rounded-lg border border-line bg-ink-2 px-3 py-2 text-sm transition-shadow focus-within:shadow-[0_0_0_4px_var(--accent-dim)]">
              <svg viewBox="0 0 16 16" className="size-4 text-fg-faint" aria-hidden>
                <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search users"
                aria-label="Search users"
                className="w-44 bg-transparent !outline-none placeholder:text-fg-faint"
              />
            </label>
          </div>
        )}

        {error && (
          <p role="alert" className="swap-in mt-6 rounded-md border border-danger/30 bg-danger-dim px-4 py-3 text-danger">
            {error}
          </p>
        )}

        <div className="panel mt-4 overflow-hidden">
          <div className="scroll-x overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
              <thead className="bg-ink-1/60 text-xs tracking-wide text-fg-faint uppercase">
                <tr className="border-b border-line">
                  <th scope="col" className="py-3 pr-3 pl-5 font-normal">User</th>
                  <th scope="col" className="py-3 pr-3 font-normal">Role</th>
                  <th scope="col" className="py-3 pr-3 font-normal">Files owned</th>
                  <th scope="col" className="py-3 pr-3 font-normal">Joined</th>
                  <th scope="col" className="py-3 pr-3 font-normal">Status</th>
                  <th scope="col" className="py-3 pr-5 text-right font-normal">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {users === null &&
                  [0, 1, 2].map((i) => (
                    <tr key={i}>
                      <td colSpan={6} className="px-5 py-2">
                        <div className="h-8 animate-pulse rounded bg-ink-1" />
                      </td>
                    </tr>
                  ))}
                {users && visible.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-fg-faint">No accounts match.</td>
                  </tr>
                )}
                {visible.map((u, i) => {
                  const self = u.id === user.id;
                  return (
                    <tr key={u.id} style={{ animationDelay: `${i * 30}ms` }} className={`tile-in group border-t border-line transition-colors first:border-t-0 hover:bg-ink-1/60 ${u.is_active ? "" : "bg-ink-1/70"}`}>
                      <td className="py-3 pr-3 pl-5">
                        <span className={`flex items-center gap-3 ${u.is_active ? "" : "opacity-60"}`}>
                          <Avatar name={u.username} />
                          <span className="font-medium">{u.username}</span>
                          {self && <span className="text-fg-faint">(you)</span>}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${u.role === "admin" ? "bg-accent text-white" : "bg-ink-3 text-fg-muted"}`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span className="flex items-center gap-2.5 text-fg-muted tabular-nums">
                          <span className="w-5">{u.documents}</span>
                          <span className="h-1 w-16 overflow-hidden rounded-full bg-ink-3">
                            <span className="block h-full rounded-full bg-accent/70" style={{ width: `${(u.documents / mostFiles) * 100}%` }} />
                          </span>
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-fg-muted">{new Date(u.created_at).toLocaleDateString()}</td>
                      <td className="py-3 pr-3">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${u.is_active ? "bg-accent/10 text-accent" : "bg-danger-dim text-danger"}`}>
                          <span className="relative flex size-1.5">
                            {u.is_active && <span className="absolute inset-0 animate-ping rounded-full bg-current opacity-50" />}
                            <span className="relative size-1.5 rounded-full bg-current" />
                          </span>
                          {u.is_active ? "Active" : "Disabled"}
                        </span>
                      </td>
                      <td className="py-3 pr-5 text-right whitespace-nowrap">
                        {self ? null : confirm === u.id ? (
                          <span className="inline-flex items-center gap-3">
                            <span className="text-fg-muted">{u.is_active ? "Sign them out and block?" : "Let them sign in again?"}</span>
                            <button
                              type="button"
                              onClick={() => toggle(u)}
                              disabled={busy === u.id}
                              className={`font-medium hover:underline ${u.is_active ? "text-danger" : "text-accent"}`}
                            >
                              {busy === u.id ? "…" : "Yes"}
                            </button>
                            <button type="button" onClick={() => setConfirm(null)} className="text-fg-muted hover:text-fg">
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirm(u.id)}
                            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${u.is_active ? "border-line text-fg-muted opacity-70 group-hover:opacity-100 hover:border-danger/40 hover:bg-danger-dim hover:text-danger" : "border-accent/40 text-accent hover:bg-accent hover:text-white"}`}
                          >
                            {u.is_active ? "Disable" : "Enable"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        <p className="mt-4 text-sm text-fg-faint">
          Disabling an account ends all of that person&apos;s sessions straight away. Their documents stay encrypted and
          untouched.
        </p>
      </main>
    </div>
  );
}
