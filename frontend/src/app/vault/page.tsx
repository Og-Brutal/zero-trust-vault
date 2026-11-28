"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { DocumentTable } from "@/components/vault/DocumentTable";
import { UploadZone } from "@/components/vault/UploadZone";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatSize, listDocuments, type Doc } from "@/lib/documents";

export default function VaultPage() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);

  // UX redirect only. The API itself refuses every request without a valid session.
  // Skipped while signing out, which does its own full-page navigation.
  useEffect(() => {
    if (!loading && !user && !leaving) router.replace("/login");
  }, [loading, user, leaving, router]);

  const load = useCallback(() => {
    listDocuments()
      .then((d) => {
        setDocs(d);
        setLoadError(null);
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) router.replace("/login");
        else setLoadError(e instanceof ApiError ? e.message : "Couldn't load your documents.");
      });
  }, [router]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  if (loading || !user) {
    return (
      <div className="grid min-h-screen place-items-center text-fg-faint" aria-busy="true">
        {leaving ? "Signing out…" : "Loading your vault…"}
      </div>
    );
  }

  async function signOut() {
    setLeaving(true);
    try {
      await logout(); // server revokes the session
    } finally {
      // Full page load: drops every bit of in-memory state (document list, user) instead of
      // a client-side transition that could race with the redirect above.
      window.location.replace("/login");
    }
  }

  const total = docs?.reduce((n, d) => n + d.size, 0) ?? 0;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-ink-0/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <Logo />
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden text-fg-muted sm:inline">
              Signed in as <span className="font-medium text-fg">{user.username}</span>
              {user.role === "admin" && (
                <span className="ml-2 rounded-full bg-accent-dim px-2 py-0.5 text-xs font-medium text-accent">admin</span>
              )}
            </span>
            <button type="button" onClick={signOut} disabled={leaving} className="btn btn-ghost py-1.5! text-sm!">
              {leaving ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-12 pb-20 sm:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-fg-muted">Hello, {user.username}</p>
            <h1 className="serif mt-1 text-5xl font-medium">My documents</h1>
          </div>
          {docs && docs.length > 0 && (
            <dl className="flex gap-8 text-sm">
              <div>
                <dt className="text-fg-faint">Files</dt>
                <dd className="serif text-2xl tabular-nums">{docs.length}</dd>
              </div>
              <div>
                <dt className="text-fg-faint">Stored</dt>
                <dd className="serif text-2xl tabular-nums">{formatSize(total)}</dd>
              </div>
              <div>
                <dt className="text-fg-faint">Encryption</dt>
                <dd className="serif text-2xl">AES-256</dd>
              </div>
            </dl>
          )}
        </div>

        <section className="mt-10" aria-label="Upload">
          <UploadZone
            onUploaded={(doc) => {
              setDocs((xs) => [doc, ...(xs ?? [])]);
              setFresh(doc.id);
              setTimeout(() => setFresh((f) => (f === doc.id ? null : f)), 2500);
            }}
          />
        </section>

        <section className="mt-12" aria-label="Your files">
          {loadError ? (
            <p role="alert" className="rounded-md border border-danger/30 bg-danger-dim px-4 py-3 text-danger">
              {loadError}{" "}
              <button type="button" onClick={load} className="font-medium underline">
                Try again
              </button>
            </p>
          ) : docs === null ? (
            <div className="panel space-y-3 p-5" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-10 animate-pulse rounded bg-ink-1" />
              ))}
            </div>
          ) : docs.length === 0 ? (
            <div className="py-10 text-center">
              <p className="serif text-2xl">Nothing here yet</p>
              <p className="mt-2 text-fg-muted">Upload a file above. It&apos;s encrypted before it reaches the disk.</p>
            </div>
          ) : (
            <DocumentTable docs={docs} fresh={fresh} onDeleted={(id) => setDocs((xs) => (xs ?? []).filter((d) => d.id !== id))} />
          )}
        </section>
      </main>
    </div>
  );
}
