"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SystemStatus } from "@/components/SystemStatus";

export type RailItem = { id: string; label: string };

/** Brand glyph: a vault "aperture" — a square with one sealed corner. */
export function Mark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="3" y="3" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3 19 L13 29" stroke="currentColor" strokeWidth="1.5" />
      <rect x="12" y="12" width="8" height="8" fill="var(--signal)" />
    </svg>
  );
}

/**
 * Vertical section rail (desktop) / slim top bar (mobile).
 * Tracks the section in view and lights its index — navigation doubles as a progress readout.
 */
export function Rail({ items }: { items: RailItem[] }) {
  const [active, setActive] = useState(items[0]?.id);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (vis) setActive(vis.target.id);
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: [0, 0.25, 0.5] },
    );
    items.forEach((it) => {
      const el = document.getElementById(it.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [items]);

  return (
    <>
      {/* Desktop rail */}
      <nav
        aria-label="Sections"
        className="fixed inset-y-0 left-0 z-40 hidden w-[76px] flex-col items-center justify-between border-r border-line bg-ink-0/70 py-6 backdrop-blur-md lg:flex"
      >
        <Link href="/" aria-label="Zero-Trust Vault home" className="text-fg transition-colors hover:text-signal">
          <Mark className="size-8" />
        </Link>

        <ol className="flex flex-col items-center gap-8">
          {items.map((it, i) => {
            const on = active === it.id;
            return (
              <li key={it.id}>
                <a
                  href={`#${it.id}`}
                  aria-current={on ? "true" : undefined}
                  className="group flex flex-col items-center gap-3 font-mono text-[10px] tracking-[0.25em] uppercase"
                >
                  <span className={`tabular-nums transition-colors ${on ? "text-signal" : "text-fg-faint group-hover:text-fg-muted"}`}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span
                    className={`transition-colors [writing-mode:vertical-rl] ${on ? "text-fg" : "text-fg-faint group-hover:text-fg-muted"}`}
                  >
                    {it.label}
                  </span>
                  <span className={`h-6 w-px transition-all duration-500 ${on ? "bg-signal" : "bg-line"}`} />
                </a>
              </li>
            );
          })}
        </ol>

        <SystemStatus compact />
      </nav>

      {/* Mobile bar */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-line bg-ink-0/80 px-4 py-3 backdrop-blur-md lg:hidden">
        <Link href="/" className="flex items-center gap-2.5 text-fg">
          <Mark className="size-6" />
          <span className="font-display text-base font-bold tracking-tight">Zero-Trust Vault</span>
        </Link>
        <Link href="/login" className="font-mono text-[11px] tracking-wider text-fg-muted uppercase hover:text-fg">
          Sign in
        </Link>
      </header>
    </>
  );
}
