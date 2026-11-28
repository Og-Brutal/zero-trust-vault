import Link from "next/link";
import { Reveal } from "@/components/Reveal";
import { SystemStatus } from "@/components/SystemStatus";
import { Rail } from "@/components/shell/Rail";
import { AccessMatrix } from "@/components/viz/AccessMatrix";
import { CipherConsole } from "@/components/viz/CipherConsole";
import { HashLedger } from "@/components/viz/HashLedger";
import { KeyEnvelope } from "@/components/viz/KeyEnvelope";

const SECTIONS = [
  { id: "seal", label: "Seal" },
  { id: "envelope", label: "Keys" },
  { id: "ledger", label: "Ledger" },
  { id: "access", label: "Access" },
];

function SectionHead({ index, kicker, title, children }: { index: string; kicker: string; title: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <p className="eyebrow">
        <span className="text-signal">{index}</span> / {kicker}
      </p>
      <h2 className="display mt-5 text-5xl sm:text-6xl">{title}</h2>
      <p className="mt-6 max-w-md text-[15px] leading-relaxed text-fg-muted">{children}</p>
    </div>
  );
}

export default function Home() {
  return (
    <>
      <Rail items={SECTIONS} />

      <main className="lg:pl-[76px]">
        {/* Top utility line */}
        <div className="hidden items-center justify-between px-10 pt-6 lg:flex xl:px-16">
          <SystemStatus />
          <nav aria-label="Account" className="flex items-center gap-8 font-mono text-[11px] tracking-wider uppercase">
            <Link href="/login" className="text-fg-muted transition-colors hover:text-fg">
              Sign in
            </Link>
            <Link href="/register" className="text-fg transition-colors hover:text-signal">
              Create account →
            </Link>
          </nav>
        </div>

        {/* 01 — Hero / Seal */}
        <section id="seal" className="relative grid min-h-[calc(100svh-4rem)] items-center gap-14 px-4 py-16 sm:px-10 lg:grid-cols-12 xl:px-16">
          <div className="lg:col-span-7">
            <p className="eyebrow">Secure document vault · CS3002</p>
            <h1 className="display mt-6 text-[clamp(3.5rem,9vw,8.5rem)]">
              Trust
              <br />
              nothing.
              <br />
              <span className="bg-linear-to-r from-signal via-[#e4ffb0] to-ion bg-clip-text text-transparent">Seal</span>{" "}
              <span className="[-webkit-text-stroke:1.5px_var(--fg-muted)] [color:transparent]">everything.</span>
            </h1>
            <p className="mt-8 max-w-lg text-lg leading-relaxed text-fg-muted">
              Every document is encrypted with its own key before it touches disk. Every request is re-authorized. Every
              action is written to a ledger that can&apos;t be quietly rewritten.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <Link href="/register" className="btn btn-primary">
                Open your vault <span className="arrow">→</span>
              </Link>
              <a href="#envelope" className="btn btn-ghost">
                How it&apos;s sealed
              </a>
            </div>
          </div>

          <div className="relative lg:col-span-5 lg:mt-32">
            <span
              aria-hidden
              className="absolute top-0 -left-8 hidden font-mono text-[10px] tracking-[0.3em] text-fg-faint uppercase [writing-mode:vertical-rl] xl:block"
            >
              WebCrypto · runs in this tab
            </span>
            <div aria-hidden className="absolute -inset-10 -z-10 bg-[radial-gradient(closest-side,rgba(145,132,255,0.18),transparent)]" />
            <CipherConsole />
            <p className="mt-3 font-mono text-[11px] leading-relaxed text-fg-faint">
              Try it: edit the text, then flip a single bit. GCM&apos;s auth tag refuses the whole message.
            </p>
          </div>
        </section>

        {/* 02 — Envelope encryption */}
        <section id="envelope" className="border-t border-line px-4 py-28 sm:px-10 xl:px-16">
          <div className="grid gap-16 lg:grid-cols-12">
            <Reveal className="lg:col-span-4">
              <SectionHead index="02" kicker="Envelope encryption" title={<>One key per&nbsp;file.</>}>
                A fresh 256-bit data key seals each document. That key is itself wrapped by a master key that lives outside
                the database — so a stolen database, or a stolen storage folder, is just noise.
              </SectionHead>
              <ul className="mt-10 space-y-3 font-mono text-[12px] text-fg-muted">
                <li>
                  <span className="text-signal">AES-256-GCM</span> confidentiality + integrity
                </li>
                <li>
                  <span className="text-ion">96-bit nonce</span> random, never reused
                </li>
                <li>
                  <span className="text-amber">Rotation</span> re-wrap keys, not files
                </li>
              </ul>
            </Reveal>
            <Reveal delay={120} className="lg:col-span-8 lg:pt-16">
              <KeyEnvelope />
            </Reveal>
          </div>
        </section>

        {/* 03 — Ledger (full bleed, title right-aligned for asymmetry) */}
        <section id="ledger" className="relative border-t border-line bg-ink-1/60 px-4 py-28 sm:px-10 xl:px-16">
          <Reveal className="ml-auto max-w-xl text-right [&_p]:ml-auto">
            <SectionHead index="03" kicker="Tamper-evident audit" title={<>A ledger that remembers.</>}>
              Each entry carries the hash of the one before it. Rewrite or delete a single row and every link after it stops
              verifying. Go ahead — try to cover your tracks.
            </SectionHead>
          </Reveal>
          <Reveal delay={100} className="mt-16">
            <HashLedger />
          </Reveal>
        </section>

        {/* 04 — Access */}
        <section id="access" className="border-t border-line px-4 py-28 sm:px-10 xl:px-16">
          <Reveal className="max-w-2xl">
            <SectionHead index="04" kicker="Zero-trust access" title={<>Hiding a button is not security.</>}>
              Roles are enforced by the server on every single request — upload, download, share, revoke. Even the
              administrator can&apos;t read your files.
            </SectionHead>
          </Reveal>
          <Reveal delay={100} className="mt-16">
            <AccessMatrix />
          </Reveal>
        </section>

        {/* Closing */}
        <footer className="border-t border-line px-4 py-16 sm:px-10 xl:px-16">
          <div className="flex flex-col justify-between gap-10 lg:flex-row lg:items-end">
            <p className="display max-w-3xl text-4xl text-fg-muted sm:text-5xl">
              Not the largest system. <span className="text-fg">A defensible one.</span>
            </p>
            <div className="flex flex-col items-start gap-4 lg:items-end">
              <Link href="/register" className="btn btn-primary">
                Create account <span className="arrow">→</span>
              </Link>
              <p className="font-mono text-[11px] tracking-wider text-fg-faint uppercase">
                Zero-Trust Vault · CS3002 Information Security
              </p>
            </div>
          </div>
        </footer>
      </main>
    </>
  );
}
