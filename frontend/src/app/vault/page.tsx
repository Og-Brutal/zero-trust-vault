"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { DocumentTable } from "@/components/vault/DocumentTable";
import { ShareDrawer } from "@/components/vault/ShareDrawer";
import { UploadZone } from "@/components/vault/UploadZone";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatSize, listDocuments, type Doc } from "@/lib/documents";

type Filter = "all" | "mine" | "shared";

export default function VaultPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const leaving = useRef(false);
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [sharing, setSharing] = useState<Doc | null>(null);

  // UX redirect only. The API itself refuses every request without a valid session.
  useEffect(() => {
    if (!loading && !user && !leaving.current) router.replace("/login");
  }, [loading, user, router]);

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

  const closeShare = useCallback(() => setSharing(null), []);

  if (loading || !user) {
    return (
      <div className="grid min-h-screen place-items-center text-fg-faint" aria-busy="true">
        Loading your vault…
      </div>
    );
  }

  const mine = docs?.filter((d) => d.my_role === "owner") ?? [];
  const shared = docs?.filter((d) => d.my_role !== "owner") ?? [];
  const visible = filter === "mine" ? mine : filter === "shared" ? shared : (docs ?? []);
  const total = mine.reduce((n, d) => n + d.size, 0);

  const tabs: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "All", count: docs?.length ?? 0 },
    { id: "mine", label: "Mine", count: mine.length },
    { id: "shared", label: "Shared with me", count: shared.length },
  ];

  const markFresh = (id: string) => {
    setFresh(id);
    setTimeout(() => setFresh((f) => (f === id ? null : f)), 2500);
  };

  return (
    <div className="min-h-screen">
      <AppHeader onSigningOut={() => (leaving.current = true)} />

      <main className="mx-auto max-w-6xl px-4 pt-12 pb-20 sm:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-fg-muted">Hello, {user.username}</p>
            <h1 className="serif mt-1 text-5xl font-medium">My documents</h1>
          </div>
          {docs && docs.length > 0 && (
            <dl className="flex gap-8 text-sm">
              <div>
                <dt className="text-fg-faint">Your files</dt>
                <dd className="serif text-2xl tabular-nums">{mine.length}</dd>
              </div>
              <div>
                <dt className="text-fg-faint">Shared with you</dt>
                <dd className="serif text-2xl tabular-nums">{shared.length}</dd>
              </div>
              <div>
                <dt className="text-fg-faint">Stored</dt>
                <dd className="serif text-2xl tabular-nums">{formatSize(total)}</dd>
              </div>
            </dl>
          )}
        </div>

        <section className="mt-10" aria-label="Upload">
          <UploadZone
            onUploaded={(doc) => {
              setDocs((xs) => [doc, ...(xs ?? [])]);
              setFilter((f) => (f === "shared" ? "all" : f));
              markFresh(doc.id);
            }}
          />
        </section>

        <section className="mt-12" aria-label="Your files">
          {docs && docs.length > 0 && (
            <div role="tablist" aria-label="Filter documents" className="mb-4 inline-flex rounded-lg border border-line bg-ink-1 p-1">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={filter === t.id}
                  onClick={() => setFilter(t.id)}
                  className={`rounded-md px-3.5 py-1.5 text-sm transition-all ${
                    filter === t.id ? "bg-ink-2 font-medium text-fg shadow-sm" : "text-fg-muted hover:text-fg"
                  }`}
                >
                  {t.label}
                  <span className={`ml-1.5 tabular-nums ${filter === t.id ? "text-accent" : "text-fg-faint"}`}>{t.count}</span>
                </button>
              ))}
            </div>
          )}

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
          ) : visible.length === 0 ? (
            <div className="py-10 text-center">
              <p className="serif text-2xl">{filter === "shared" ? "Nobody has shared anything with you yet" : "Nothing here yet"}</p>
              <p className="mt-2 text-fg-muted">
                {filter === "shared"
                  ? "When someone shares a document with you, it shows up here."
                  : "Upload a file above. It's encrypted before it reaches the disk."}
              </p>
            </div>
          ) : (
            <DocumentTable
              docs={visible}
              fresh={fresh}
              onDeleted={(id) => setDocs((xs) => (xs ?? []).filter((d) => d.id !== id))}
              onChanged={(doc) => {
                setDocs((xs) => (xs ?? []).map((d) => (d.id === doc.id ? doc : d)));
                markFresh(doc.id);
              }}
              onShare={setSharing}
            />
          )}
        </section>
      </main>

      <ShareDrawer
        doc={sharing}
        onClose={closeShare}
        onCountChange={(id, n) => setDocs((xs) => (xs ?? []).map((d) => (d.id === id ? { ...d, shared_with: n } : d)))}
      />
    </div>
  );
}
