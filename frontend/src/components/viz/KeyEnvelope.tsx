"use client";

import { useState } from "react";

const DOCS = [
  { id: "a", name: "q3-report.pdf", dek: "DEK·7f3a" },
  { id: "b", name: "contract.docx", dek: "DEK·c21e" },
  { id: "c", name: "payroll.xlsx", dek: "DEK·09bd" },
];

/**
 * Envelope encryption, drawn as the real key hierarchy:
 *   MASTER KEY (KEK, in .env) ──wraps──▶ per-document DEK (stored wrapped in DB) ──encrypts──▶ blob on disk
 * Hover/focus a document to trace its path. Lines are animated only on the active path.
 */
export function KeyEnvelope() {
  const [active, setActive] = useState<string | null>(null);
  const ys = [70, 190, 310];

  return (
    <figure className="scroll-x w-full overflow-x-auto">
      <svg viewBox="0 0 760 380" className="h-auto w-full min-w-[600px]" role="img" aria-labelledby="env-title env-desc">
        <title id="env-title">Envelope encryption key hierarchy</title>
        <desc id="env-desc">
          A single master key stored outside the database wraps a unique data key for each document. Each data key
          encrypts exactly one document blob in storage.
        </desc>

        {/* zones */}
        {[
          { x: 0, label: "ENV · outside DB" },
          { x: 270, label: "SQLITE · wrapped keys" },
          { x: 530, label: "STORAGE · ciphertext" },
        ].map((z) => (
          <text key={z.x} x={z.x + 4} y={14} fill="var(--fg-faint)" fontSize="10" letterSpacing="2" fontFamily="var(--font-geist-mono)">
            {z.label}
          </text>
        ))}
        <line x1="250" y1="0" x2="250" y2="380" stroke="var(--line)" strokeDasharray="2 6" />
        <line x1="510" y1="0" x2="510" y2="380" stroke="var(--line)" strokeDasharray="2 6" />

        {/* paths */}
        {DOCS.map((d, i) => {
          const on = active === null || active === d.id;
          const hot = active === d.id;
          return (
            <g key={d.id} style={{ transition: "opacity .4s" }} opacity={on ? 1 : 0.18}>
              <path
                d={`M 200 190 C 240 190, 250 ${ys[i]}, 290 ${ys[i]}`}
                fill="none"
                stroke="var(--ion)"
                strokeWidth={hot ? 1.6 : 1}
                className={hot ? "flow" : ""}
                opacity={0.8}
              />
              <path
                d={`M 450 ${ys[i]} L 550 ${ys[i]}`}
                fill="none"
                stroke="var(--signal)"
                strokeWidth={hot ? 1.6 : 1}
                className={hot ? "flow" : ""}
                opacity={0.7}
              />
            </g>
          );
        })}

        {/* KEK */}
        <g>
          <rect x="10" y="140" width="190" height="100" rx="3" fill="var(--ion-dim)" stroke="var(--ion)" strokeOpacity="0.5" />
          <text x="28" y="172" fill="var(--ion)" fontSize="10" letterSpacing="2" fontFamily="var(--font-geist-mono)">
            KEK · AES-256
          </text>
          <text x="28" y="204" fill="var(--fg)" fontSize="24" fontWeight="700" fontFamily="var(--font-display)" letterSpacing="-0.5">
            Master key
          </text>
          <text x="28" y="226" fill="var(--fg-faint)" fontSize="10.5" fontFamily="var(--font-geist-mono)">
            never stored with data
          </text>
        </g>

        {/* DEKs + blobs */}
        {DOCS.map((d, i) => {
          const on = active === null || active === d.id;
          return (
            <g
              key={d.id}
              tabIndex={0}
              role="button"
              aria-label={`Trace ${d.name}`}
              onMouseEnter={() => setActive(d.id)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(d.id)}
              onBlur={() => setActive(null)}
              style={{ cursor: "pointer", outline: "none", transition: "opacity .4s" }}
              opacity={on ? 1 : 0.25}
            >
              <rect x="290" y={ys[i] - 26} width="160" height="52" rx="3" fill="var(--ink-3)" stroke="var(--line-strong)" />
              <text x="306" y={ys[i] - 4} fill="var(--fg)" fontSize="14" fontFamily="var(--font-geist-mono)">
                {d.dek}
              </text>
              <text x="306" y={ys[i] + 14} fill="var(--fg-faint)" fontSize="10" fontFamily="var(--font-geist-mono)">
                wrapped by KEK
              </text>

              <rect x="550" y={ys[i] - 26} width="200" height="52" rx="3" fill="var(--ink-1)" stroke="var(--signal)" strokeOpacity={active === d.id ? 0.7 : 0.2} />
              <text x="566" y={ys[i] - 4} fill="var(--fg)" fontSize="14" fontFamily="var(--font-geist-sans)">
                {d.name}
              </text>
              <text x="566" y={ys[i] + 14} fill="var(--signal)" fillOpacity="0.75" fontSize="10" fontFamily="var(--font-geist-mono)">
                {`${d.id}9e…41.bin · GCM sealed`}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="sr-only">Hover or focus a document to trace which key protects it.</figcaption>
    </figure>
  );
}
