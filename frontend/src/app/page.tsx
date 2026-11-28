import Link from "next/link";
import { AccountLinks } from "@/components/AccountLinks";
import { Logo, LogoMark } from "@/components/Logo";
import { AccessMatrix } from "@/components/viz/AccessMatrix";
import { CipherConsole } from "@/components/viz/CipherConsole";
import { FlowSteps } from "@/components/viz/FlowSteps";
import { HashLedger } from "@/components/viz/HashLedger";
import { KeyEnvelope } from "@/components/viz/KeyEnvelope";
import { PasswordHashAnatomy } from "@/components/viz/PasswordHashAnatomy";
import { SealCard } from "@/components/viz/SealCard";

// Add the team members' names / roll numbers here; the line is hidden while empty.
const TEAM: string[] = ["Muhammad Ali (23F-3016)", "Abdul Wahab (23F-3043)", "Muhammad Tayyab (23F-3058)"];

const NAV = [
  ["How it works", "#how"],
  ["Passwords", "#passwords"],
  ["Encryption", "#encryption"],
  ["Audit log", "#audit"],
  ["Access", "#access"],
];

const FACTS = [
  ["AES-256-GCM", "one key per file"],
  ["Argon2id", "password hashing"],
  ["HMAC chain", "tamper-evident log"],
];

export default function Home() {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-ink-0/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 py-3.5 sm:px-8">
          <Logo />
          <nav aria-label="Sections" className="hidden items-center gap-7 text-sm text-fg-muted md:flex">
            {NAV.map(([label, href]) => (
              <a key={href} href={href} className="link hover:text-fg">
                {label}
              </a>
            ))}
          </nav>
          <AccountLinks />
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 sm:px-8">
        {/* Intro */}
        <section className="grid items-center gap-14 overflow-x-clip pt-16 pb-20 lg:grid-cols-12 lg:pt-24 lg:pb-28">
          <div className="lg:col-span-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-ink-2 px-3 py-1 text-sm text-fg-muted">
              <span className="size-1.5 rounded-full bg-accent" />
              CS3002 Information Security · Semester project
            </p>
            <h1 className="serif mt-6 text-5xl leading-[1.05] font-medium sm:text-6xl lg:text-7xl">
              Zero-Trust
              <br />
              <em className="font-normal text-accent">Vault</em>
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-fg-muted">
              A document management system where we encrypt every file and check permissions on every request.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className="btn btn-primary">
                Create an account
              </Link>
              <a href="#how" className="btn btn-ghost">
                See how it works
              </a>
            </div>
            <dl className="mt-12 flex flex-wrap gap-x-8 gap-y-4 border-t border-line pt-6">
              {FACTS.map(([k, v]) => (
                <div key={k}>
                  <dt className="font-medium">{k}</dt>
                  <dd className="text-sm text-fg-faint">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="lg:col-span-6 lg:pl-8">
            <SealCard />
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-20 border-t border-line py-24">
          <div className="mb-12 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <h2 className="serif text-4xl font-medium">How it works</h2>
            <p className="max-w-md text-fg-muted">
              What happens to a file from upload to download. Click through the steps.
            </p>
          </div>
          <FlowSteps />
        </section>

        {/* Passwords */}
        <section id="passwords" className="scroll-mt-20 border-t border-line py-24">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 lg:order-2">
              <div className="panel p-6 sm:p-8">
                <PasswordHashAnatomy />
              </div>
            </div>
            <div className="lg:col-span-5 lg:order-1">
              <h2 className="serif text-4xl font-medium">What we do with your password</h2>
              <p className="mt-5 leading-relaxed text-fg-muted">
                We never store it. The server runs it through Argon2id and keeps only the result, which looks like the line
                on the right. Hover over each part to see what it means.
              </p>
              <ul className="mt-6 space-y-2.5 text-sm text-fg-muted">
                <li className="flex gap-2.5">
                  <span className="text-accent">✓</span>Your session lives in an HttpOnly cookie, so scripts on the page can&apos;t read it.
                </li>
                <li className="flex gap-2.5">
                  <span className="text-accent">✓</span>Sign-in attempts are rate-limited and every attempt is written to the audit log.
                </li>
                <li className="flex gap-2.5">
                  <span className="text-accent">✓</span>Signing out cancels the session on the server, not just in your browser.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Encryption */}
        <section id="encryption" className="scroll-mt-20 border-t border-line pt-24 pb-28">
          <div className="grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h2 className="serif text-4xl font-medium">How files are encrypted</h2>
              <p className="mt-5 leading-relaxed text-fg-muted">
                We use AES-256-GCM. Besides hiding the contents, GCM adds an authentication tag, so if even one bit of
                the stored file changes, decryption fails instead of giving back wrong data.
              </p>
              <p className="mt-4 leading-relaxed text-fg-muted">
                Try it: the panel runs the same algorithm in your browser. Change the text, then flip a bit.
              </p>
            </div>
            <div className="lg:col-span-7">
              <CipherConsole />
            </div>
          </div>

          <div className="mt-24 grid items-center gap-12 lg:grid-cols-12">
            <div className="order-2 lg:order-1 lg:col-span-8">
              <div className="panel p-5 sm:p-7">
                <KeyEnvelope />
              </div>
            </div>
            <div className="order-1 lg:order-2 lg:col-span-4">
              <h3 className="serif text-2xl font-medium">Where the keys live</h3>
              <p className="mt-3 leading-relaxed text-fg-muted">
                Each file has its own data key. We encrypt that key with a master key and store only the encrypted
                version in the database. The master key stays in the server&apos;s <code className="font-mono text-[14px]">.env</code> file.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-fg-faint">
                A copy of the database or the storage folder on its own can&apos;t be decrypted. If someone gets the
                server and the <code className="font-mono">.env</code> file together, that protection is lost. We cover
                this in our threat model.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Audit log: full-width band */}
      <section id="audit" className="scroll-mt-20 bg-ink-1 py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <div className="grid gap-6 md:grid-cols-12 md:items-end">
            <h2 className="serif text-4xl font-medium md:col-span-5">Audit log</h2>
            <p className="leading-relaxed text-fg-muted md:col-span-7">
              We log logins, uploads, downloads, shares, revokes and denied requests. Each row stores the hash of the row
              before it, so editing or deleting one row breaks the chain from that point on. Try editing a row.
            </p>
          </div>
          <div className="mt-10">
            <HashLedger />
          </div>
          <p className="mt-4 text-sm text-fg-faint">
            Sample data. The real log uses HMAC-SHA256 with a secret key and never stores passwords, keys or file contents.
          </p>
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-8">
        {/* Access */}
        <section id="access" className="scroll-mt-20 py-24">
          <h2 className="serif text-4xl font-medium">Who can do what</h2>
          <p className="mt-3 mb-10 max-w-xl text-fg-muted">
            The server checks these rules on every request. Hiding a button in the UI isn&apos;t enough. Click a role to
            see the check.
          </p>
          <div className="panel p-5 sm:p-7">
            <AccessMatrix />
          </div>
        </section>
      </div>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-10 text-sm text-fg-faint sm:flex-row sm:justify-between sm:px-8">
          <div className="flex items-center gap-2.5 text-fg">
            <LogoMark />
            <span className="serif font-semibold">Zero-Trust Vault</span>
          </div>
          <p>
            CS3002 Information Security, FAST-NUCES Chiniot-Faisalabad
            {TEAM.length > 0 && <> · {TEAM.join(", ")}</>}
          </p>
          <p>Next.js · FastAPI · SQLite</p>
        </div>
      </footer>
    </>
  );
}
