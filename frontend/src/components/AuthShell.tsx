import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { PasswordHashAnatomy } from "@/components/viz/PasswordHashAnatomy";

/** Two-column layout for sign-in and registration: form on the left, how passwords are stored on the right. */
export function AuthShell({ title, intro, children, footer }: { title: string; intro: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-8">
        <Logo />
        <Link href="/" className="link text-sm text-fg-muted hover:text-fg">
          Back to home
        </Link>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-4 py-10 sm:px-8 lg:grid-cols-12 lg:gap-16">
        <section className="lg:col-span-5">
          <div className="panel p-7 sm:p-9">
            <h1 className="serif text-4xl font-medium">{title}</h1>
            <p className="mt-2 text-fg-muted">{intro}</p>
            <div className="mt-8">{children}</div>
          </div>
          <p className="mt-5 text-center text-sm text-fg-muted">{footer}</p>
        </section>

        <aside className="lg:col-span-6 lg:col-start-7">
          <h2 className="serif text-2xl font-medium">What we do with your password</h2>
          <p className="mt-3 leading-relaxed text-fg-muted">
            We never store it. The server runs it through Argon2id and keeps only the result, which looks like the line
            below. Hover over each part.
          </p>
          <div className="mt-6">
            <PasswordHashAnatomy />
          </div>
          <ul className="mt-8 space-y-2 border-t border-line pt-6 text-sm text-fg-muted">
            <li>Your session is kept in an HttpOnly cookie, so scripts on the page can&apos;t read it.</li>
            <li>Sign-in attempts are rate-limited and every attempt is written to the audit log.</li>
            <li>Signing out cancels the session on the server, not just in your browser.</li>
          </ul>
        </aside>
      </main>
    </div>
  );
}
