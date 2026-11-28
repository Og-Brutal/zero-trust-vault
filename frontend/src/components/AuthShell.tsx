"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Logo } from "@/components/Logo";

/**
 * Shared frame for /login and /register. It lives in the (auth) layout, so the
 * card stays mounted when you switch between the two pages: only the inside
 * changes. The card's height eases to the new content and the new form slides
 * in from the side it "lives" on (sign in from the left, sign up from the right).
 */
export function AuthShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | undefined>(undefined);

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fromRight = path.startsWith("/register");

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-8">
        <Logo />
        <Link href="/" className="link text-sm text-fg-muted hover:text-fg">
          ← Back to home
        </Link>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 pt-8 pb-16 sm:items-center sm:pt-0">
        <div className="w-full max-w-[26rem]">
          <div className="relative">
            {/* paper stack behind the card; it tilts the other way when the page changes */}
            <div
              aria-hidden
              className="panel absolute inset-0 translate-x-2 translate-y-2 transition-transform duration-500"
              style={{ transform: `translate(8px, 8px) rotate(${fromRight ? -1.5 : 1.5}deg)`, transitionTimingFunction: "var(--ease)" }}
            />
            <div
              className="panel relative overflow-hidden transition-[height] duration-500"
              style={{ height, transitionTimingFunction: "var(--ease)" }}
            >
              <div ref={inner} className="p-7 sm:p-9">
                <div key={path} className={fromRight ? "auth-in-right" : "auth-in-left"}>
                  {children}
                </div>
              </div>
            </div>
          </div>

          <p className="mt-8 flex items-start justify-center gap-2 text-center text-sm text-fg-faint">
            <span aria-hidden className="text-accent">●</span>
            <span>
              We never store your password, only an Argon2id hash.{" "}
              <Link href="/#passwords" className="text-fg-muted underline underline-offset-4 hover:text-fg">
                How it works
              </Link>
            </span>
          </p>
        </div>
      </main>
    </div>
  );
}
