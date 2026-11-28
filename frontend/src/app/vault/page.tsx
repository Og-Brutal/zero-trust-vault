"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/lib/auth";

export default function VaultPage() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

  // UX redirect only. The API itself refuses every request without a valid session.
  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="grid min-h-screen place-items-center text-fg-faint" aria-busy="true">
        Loading your vault…
      </div>
    );
  }

  async function signOut() {
    setLeaving(true);
    await logout();
    router.replace("/login");
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-ink-0/85 backdrop-blur-md">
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

      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-8">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-fg-muted">Hello, {user.username}</p>
            <h1 className="serif mt-1 text-5xl font-medium">My documents</h1>
          </div>
          <p className="text-sm text-fg-faint">Member since {new Date(user.created_at).toLocaleDateString()}</p>
        </div>

        <div className="panel mt-10 grid place-items-center border-dashed px-6 py-20 text-center">
          <div className="max-w-sm">
            <h2 className="serif text-2xl font-medium">No documents yet</h2>
            <p className="mt-2 text-fg-muted">
              Uploading is the next thing we&apos;re building. Files will be encrypted on the server before they&apos;re
              saved.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
