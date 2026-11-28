"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/lib/auth";

/** Header for signed-in pages: section links, who you are, sign out. */
export function AppHeader({ onSigningOut }: { onSigningOut?: () => void }) {
  const { user, logout } = useAuth();
  const path = usePathname();
  const [leaving, setLeaving] = useState(false);

  async function signOut() {
    setLeaving(true);
    onSigningOut?.();
    try {
      await logout(); // server revokes the session
    } finally {
      // Full page load: drops all in-memory state (document lists, user) and avoids redirect races.
      window.location.replace("/login");
    }
  }

  const links = [{ href: "/vault", label: "My documents" }, ...(user?.role === "admin" ? [{ href: "/admin", label: "Admin" }] : [])];

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-ink-0/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
        <div className="flex items-center gap-8">
          <Logo />
          <nav aria-label="App" className="hidden items-center gap-1 text-sm sm:flex">
            {links.map((l) => {
              const on = path.startsWith(l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={on ? "page" : undefined}
                  className={`rounded-md px-3 py-1.5 transition-colors ${on ? "bg-ink-3 font-medium text-fg" : "text-fg-muted hover:text-fg"}`}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="flex items-center gap-4 text-sm">
          {user && (
            <span className="hidden items-center gap-2 text-fg-muted md:flex">
              <Avatar name={user.username} />
              <span className="font-medium text-fg">{user.username}</span>
              {user.role === "admin" && <span className="rounded-full bg-accent-dim px-2 py-0.5 text-xs font-medium text-accent">admin</span>}
            </span>
          )}
          <button type="button" onClick={signOut} disabled={leaving} className="btn btn-ghost py-1.5! text-sm!">
            {leaving ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </div>
    </header>
  );
}

const TONES = ["#1f5c47", "#7a4b2a", "#2d4a73", "#6b3d5c", "#4f5a2a", "#7a2f2f"];

/** Initials in a circle; colour derived from the name so each person stays recognisable. */
export function Avatar({ name, size = "size-7" }: { name: string; size?: string }) {
  const hash = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return (
    <span
      aria-hidden
      className={`${size} inline-grid shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white uppercase`}
      style={{ background: TONES[hash % TONES.length] }}
    >
      {name.slice(0, 2)}
    </span>
  );
}
