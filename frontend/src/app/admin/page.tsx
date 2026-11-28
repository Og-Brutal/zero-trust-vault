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
          <dl className="mt-10 flex gap-10 border-y border-line py-5 text-sm">
            <div>
              <dt className="text-fg-faint">Accounts</dt>
              <dd className="serif text-3xl tabular-nums">{users.length}</dd>
            </div>
            <div>
              <dt className="text-fg-faint">Active</dt>
              <dd className="serif text-3xl tabular-nums">{active}</dd>
            </div>
            <div>
              <dt className="text-fg-faint">Disabled</dt>
              <dd className="serif text-3xl tabular-nums">{users.length - active}</dd>
            </div>
          </dl>
        )}

        {error && (
          <p role="alert" className="swap-in mt-6 rounded-md border border-danger/30 bg-danger-dim px-4 py-3 text-danger">
            {error}
          </p>
        )}

        <div className="panel mt-8 overflow-hidden">
          <div className="scroll-x overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
              <thead className="text-fg-faint">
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
                {users?.map((u) => {
                  const self = u.id === user.id;
                  return (
                    <tr key={u.id} className={`border-t border-line first:border-t-0 ${u.is_active ? "" : "bg-ink-1/70"}`}>
                      <td className="py-3 pr-3 pl-5">
                        <span className={`flex items-center gap-3 ${u.is_active ? "" : "opacity-60"}`}>
                          <Avatar name={u.username} />
                          <span className="font-medium">{u.username}</span>
                          {self && <span className="text-fg-faint">(you)</span>}
                        </span>
                      </td>
                      <td className="py-3 pr-3 capitalize text-fg-muted">{u.role}</td>
                      <td className="py-3 pr-3 text-fg-muted tabular-nums">{u.documents}</td>
                      <td className="py-3 pr-3 text-fg-muted">{new Date(u.created_at).toLocaleDateString()}</td>
                      <td className="py-3 pr-3">
                        <span className={`inline-flex items-center gap-1.5 ${u.is_active ? "text-accent" : "text-danger"}`}>
                          <span className="size-1.5 rounded-full bg-current" />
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
                            className={u.is_active ? "text-fg-muted hover:text-danger" : "font-medium text-accent hover:underline"}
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
