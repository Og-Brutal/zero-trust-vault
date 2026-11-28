"use client";

import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Segmented } from "@/components/Segmented";
import { AdminTabs } from "@/components/AdminTabs";
import { AppHeader, Avatar } from "@/components/AppHeader";
import { ApiError } from "@/lib/api";
import {
  AUDIT_ACTIONS,
  listAudit,
  listSuspicious,
  verifyChain,
  type AuditEntry,
  type ChainReport,
  type Suspicious,
} from "@/lib/admin";
import { useAuth } from "@/lib/auth";
import { timeAgo } from "@/lib/documents";

const PAGE = 100;
type Filters = { action: string; username: string; result: string };

export default function AuditPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const leaving = useRef(false);

  const [filters, setFilters] = useState<Filters>({ action: "", username: "", result: "" });
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [suspicious, setSuspicious] = useState<Suspicious[] | null>(null);

  useEffect(() => {
    if (leaving.current || loading) return;
    if (!user) router.replace("/login");
    else if (user.role !== "admin") router.replace("/vault");
  }, [loading, user, router]);

  const load = useCallback((f: Filters, beforeId?: number) => {
    listAudit({ ...f, before_id: beforeId, limit: PAGE })
      .then((rows) => {
        setEntries((xs) => (beforeId ? [...(xs ?? []), ...rows] : rows));
        setMore(rows.length === PAGE);
        setError(null);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Couldn't load the audit log."));
  }, []);

  // Reload when filters change (username is debounced a little while typing).
  useEffect(() => {
    if (user?.role !== "admin") return;
    const t = setTimeout(() => load(filters), filters.username ? 300 : 0);
    return () => clearTimeout(t);
  }, [user, filters, load]);

  useEffect(() => {
    if (user?.role === "admin") listSuspicious().then(setSuspicious).catch(() => setSuspicious([]));
  }, [user]);

  if (loading || !user || user.role !== "admin") {
    return <div className="grid min-h-screen place-items-center text-fg-faint">Loading…</div>;
  }

  const set = (p: Partial<Filters>) => setFilters((f) => ({ ...f, ...p }));

  return (
    <div className="min-h-screen">
      <AppHeader onSigningOut={() => (leaving.current = true)} />

      <main className="mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-8">
        <div className="mb-10">
          <AdminTabs />
        </div>

        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-fg-muted">Administration</p>
            <h1 className="serif mt-1 text-5xl font-medium">Audit log</h1>
            <p className="mt-4 max-w-md leading-relaxed text-fg-muted">
              Every sign-in, upload, download, share, revoke and denied request. Rows can only be added: the database blocks
              edits and deletes, and each row carries an HMAC of the one before it.
            </p>
          </div>
          <div className="lg:col-span-6 lg:col-start-7">
            <ChainCheck onBroken={(id) => setOpen(id)} />
          </div>
        </div>

        <div className="mt-14 grid gap-10 lg:grid-cols-12">
          {/* Log */}
          <section className="min-w-0 lg:col-span-8" aria-label="Entries">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <select
                value={filters.action}
                onChange={(e) => set({ action: e.target.value })}
                aria-label="Filter by event"
                className="rounded-lg border border-line bg-ink-2 px-3 py-2 text-sm !outline-none transition-shadow hover:border-line-strong focus:shadow-[0_0_0_4px_var(--accent-dim)]"
              >
                <option value="">All events</option>
                {AUDIT_ACTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
              <input
                value={filters.username}
                onChange={(e) => set({ username: e.target.value })}
                placeholder="Username"
                aria-label="Filter by username"
                className="w-36 rounded-lg border border-line bg-ink-2 px-3 py-2 text-sm !outline-none transition-shadow placeholder:text-fg-faint hover:border-line-strong focus:shadow-[0_0_0_4px_var(--accent-dim)]"
              />
              <Segmented
                label="Filter by result"
                value={filters.result || "all"}
                onChange={(v) => set({ result: v === "all" ? "" : v })}
                options={[
                  { id: "all", label: "All" },
                  { id: "ok", label: "OK" },
                  { id: "fail", label: "Failed" },
                  { id: "denied", label: "Denied" },
                ]}
              />
              {(filters.action || filters.username || filters.result) && (
                <button type="button" onClick={() => setFilters({ action: "", username: "", result: "" })} className="text-sm text-fg-muted hover:text-fg">
                  Clear
                </button>
              )}
            </div>

            {error && <p className="mb-4 rounded-md border border-danger/30 bg-danger-dim px-4 py-3 text-danger">{error}</p>}

            <div className="panel overflow-hidden">
              <div className="scroll-x overflow-x-auto">
                <table className="w-full min-w-[38rem] border-collapse text-left text-sm">
                  <thead className="text-fg-faint">
                    <tr className="border-b border-line">
                      <th scope="col" className="py-3 pr-3 pl-5 font-normal">#</th>
                      <th scope="col" className="py-3 pr-3 font-normal">When</th>
                      <th scope="col" className="py-3 pr-3 font-normal">Who</th>
                      <th scope="col" className="py-3 pr-3 font-normal">Event</th>
                      <th scope="col" className="py-3 pr-5 font-normal">Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries === null &&
                      [0, 1, 2, 3].map((i) => (
                        <tr key={i}>
                          <td colSpan={5} className="px-5 py-2">
                            <div className="h-7 animate-pulse rounded bg-ink-1" />
                          </td>
                        </tr>
                      ))}
                    {entries?.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-5 py-10 text-center text-fg-muted">
                          No entries match these filters.
                        </td>
                      </tr>
                    )}
                    {entries?.map((e, i) => (
                      <Fragment key={e.id}>
                        <tr
                          onClick={() => setOpen(open === e.id ? null : e.id)}
                          style={{ animationDelay: `${Math.min(i, 20) * 20}ms` }}
                          className={`tile-in cursor-pointer border-t border-line first:border-t-0 transition-colors hover:bg-ink-1/70 ${
                            e.result === "denied" || e.result === "fail" ? "bg-danger-dim/60" : ""
                          } ${open === e.id ? "bg-ink-1" : ""}`}
                        >
                          <td className="py-2.5 pr-3 pl-5 text-fg-faint tabular-nums">{e.id}</td>
                          <td className="py-2.5 pr-3 whitespace-nowrap text-fg-muted" title={new Date(e.ts).toLocaleString()}>
                            {timeAgo(e.ts)}
                          </td>
                          <td className="py-2.5 pr-3">
                            {e.username ? (
                              <span className="inline-flex items-center gap-2">
                                <Avatar name={e.username} size="size-5" />
                                {e.username}
                              </span>
                            ) : (
                              <span className="text-fg-faint">system</span>
                            )}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`rounded-md px-1.5 py-0.5 font-mono text-[12px] ring-1 ring-inset ${
                                e.result === "ok" ? (e.action.startsWith("LOGIN") || e.action === "LOGOUT" ? "bg-ink-3 text-fg ring-line" : "bg-accent/10 text-accent ring-accent/20") : "bg-danger-dim text-danger ring-danger/20"
                              }`}
                            >
                              {e.action}
                            </span>
                          </td>
                          <td className="max-w-[16rem] truncate py-2.5 pr-5 text-fg-muted" title={e.details ?? ""}>
                            {e.details ?? (e.target ? <span className="font-mono text-xs">{e.target.slice(0, 8)}…</span> : "")}
                          </td>
                        </tr>
                        {open === e.id && (
                          <tr className="bg-ink-1">
                            <td colSpan={5} className="px-5 pt-1 pb-4">
                              <dl className="swap-in grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-[7rem_1fr]">
                                <dt className="text-fg-faint">Time (UTC)</dt>
                                <dd className="font-mono">{e.ts}</dd>
                                <dt className="text-fg-faint">Result</dt>
                                <dd>{e.result}</dd>
                                <dt className="text-fg-faint">IP address</dt>
                                <dd className="font-mono">{e.ip ?? "—"}</dd>
                                <dt className="text-fg-faint">Target</dt>
                                <dd className="font-mono break-all">{e.target ?? "—"}</dd>
                                <dt className="text-fg-faint">prev_hash</dt>
                                <dd className="font-mono break-all text-fg-muted">{e.prev_hash}</dd>
                                <dt className="text-fg-faint">entry_hash</dt>
                                <dd className="font-mono break-all text-fg-muted">{e.entry_hash}</dd>
                              </dl>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            {more && entries && (
              <button type="button" onClick={() => load(filters, entries.at(-1)?.id)} className="btn btn-ghost mt-4">
                Load older entries
              </button>
            )}
          </section>

          {/* Things worth a look */}
          <aside className="lg:col-span-4">
            <h2 className="serif text-2xl font-medium">Worth a look</h2>
            <p className="mt-1 text-sm text-fg-muted">Last 24 hours. Three or more failed sign-ins or denied requests, or any tampered file.</p>
            <ul className="mt-5 space-y-3">
              {suspicious === null && <li className="h-20 animate-pulse rounded-md bg-ink-1" />}
              {suspicious?.length === 0 && (
                <li className="rounded-md border border-dashed border-line-strong px-4 py-5 text-sm text-fg-muted">Nothing unusual right now.</li>
              )}
              {suspicious?.map((s) => (
                <li key={s.username}>
                  <button
                    type="button"
                    onClick={() => setFilters({ action: "", result: "", username: s.username === "(unknown)" ? "" : s.username })}
                    className="tile-in panel w-full p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-lg"
                  >
                    <span className="flex items-center gap-2.5">
                      <Avatar name={s.username} />
                      <span className="font-medium">{s.username}</span>
                      <span className="ml-auto text-xs text-fg-faint">{timeAgo(s.last_seen)}</span>
                    </span>
                    <span className="mt-3 flex flex-wrap gap-1.5">
                      {s.reasons.map((r) => (
                        <span key={r} className="rounded-full bg-danger-dim px-2 py-0.5 text-xs font-medium text-danger">
                          {r}
                        </span>
                      ))}
                    </span>
                    <span className="mt-2 block text-xs text-fg-faint">Show their entries →</span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </main>
    </div>
  );
}

/** Recomputes the HMAC chain on the server and shows the verdict as a filling bar. */
function ChainCheck({ onBroken }: { onBroken: (id: number) => void }) {
  const [report, setReport] = useState<ChainReport | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setRunning(true);
    setReport(null);
    setError(null);
    const started = performance.now();
    try {
      const r = await verifyChain();
      await new Promise((res) => setTimeout(res, Math.max(0, 700 - (performance.now() - started)))); // let the bar fill
      setReport(r);
      if (!r.ok && r.broken_at) onBroken(r.broken_at);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Check failed.");
    } finally {
      setRunning(false);
    }
  }

  const brokenAt = report && !report.ok && report.broken_at ? Math.min(1, (report.broken_at - 1) / Math.max(1, report.checked)) : null;

  return (
    <div className={`panel p-6 transition-colors duration-500 ${report && !report.ok ? "border-danger/40" : ""}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-medium">Hash chain</h2>
          <p className="mt-1 text-sm text-fg-muted">Recompute every entry&apos;s HMAC from the first one and look for gaps or edits.</p>
        </div>
        <button type="button" onClick={run} disabled={running} className="btn btn-primary shrink-0 disabled:opacity-60">
          {running ? "Checking…" : report ? "Check again" : "Check chain"}
        </button>
      </div>

      <div className="relative mt-6 h-2 overflow-hidden rounded-full bg-ink-3" aria-hidden>
        {running && <div className="h-full w-full origin-left animate-[chain-fill_0.7s_var(--ease)_forwards] rounded-full bg-accent/70" />}
        {report?.ok && <div className="h-full w-full rounded-full bg-accent" />}
        {brokenAt !== null && (
          <>
            <div className="absolute inset-y-0 left-0 rounded-l-full bg-accent" style={{ width: `${brokenAt * 100}%` }} />
            <div className="absolute inset-y-0 right-0 bg-danger" style={{ left: `${brokenAt * 100}%` }} />
          </>
        )}
      </div>
      <style>{`@keyframes chain-fill { from { transform: scaleX(0) } to { transform: scaleX(1) } }`}</style>

      <p aria-live="polite" className="mt-3 min-h-5 text-sm">
        {error && <span className="text-danger">{error}</span>}
        {report?.ok && <span className="text-accent">All {report.checked} entries check out. Nothing was edited or removed.</span>}
        {report && !report.ok && (
          <span className="text-danger">
            Broken at entry #{report.broken_at}: {report.reason}. Entries after it can&apos;t be trusted.
          </span>
        )}
        {!report && !running && !error && <span className="text-fg-faint">Not checked yet in this session.</span>}
      </p>
    </div>
  );
}
