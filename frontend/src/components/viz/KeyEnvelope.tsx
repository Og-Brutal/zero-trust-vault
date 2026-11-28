"use client";

import { useState } from "react";

const DOCS = [
  { id: "a", name: "q3-report.pdf", dek: "DEK 7f3a…", blob: "a9e1…41.bin" },
  { id: "b", name: "contract.docx", dek: "DEK c21e…", blob: "b07c…d2.bin" },
  { id: "c", name: "payroll.xlsx", dek: "DEK 09bd…", blob: "c3f8…9a.bin" },
];

/**
 * Envelope encryption: master key (in .env) wraps one data key per document
 * (stored wrapped in SQLite); each data key encrypts one file on disk.
 * Hover or focus a file to highlight its path.
 */
export function KeyEnvelope() {
  const [active, setActive] = useState<string | null>(null);
  const ys = [70, 180, 290];
  const sans = "var(--font-geist-sans)";
  const mono = "var(--font-geist-mono)";

  return (
    <figure className="scroll-x w-full overflow-x-auto">
      <svg viewBox="0 0 760 350" className="h-auto w-full min-w-[600px]" role="img" aria-labelledby="env-title env-desc">
        <title id="env-title">How document keys are stored</title>
        <desc id="env-desc">
          One master key, kept in the server&apos;s .env file, wraps a separate data key for each document. The wrapped data
          keys are stored in SQLite. Each data key encrypts exactly one file in the storage folder.
        </desc>

        {[
          { x: 10, label: "Server .env" },
          { x: 290, label: "SQLite database" },
          { x: 550, label: "Storage folder" },
        ].map((z) => (
          <text key={z.x} x={z.x} y={16} fill="var(--fg-faint)" fontSize="13" fontFamily={sans}>
            {z.label}
          </text>
        ))}

        {DOCS.map((d, i) => {
          const hot = active === d.id;
          const dim = active !== null && !hot;
          return (
            <g key={d.id} opacity={dim ? 0.2 : 1} style={{ transition: "opacity .2s" }}>
              <path
                d={`M 200 180 C 245 180, 245 ${ys[i]}, 290 ${ys[i]}`}
                fill="none"
                stroke={hot ? "var(--accent)" : "var(--line-strong)"}
                strokeWidth={hot ? 2 : 1.25}
              />
              <path d={`M 450 ${ys[i]} L 550 ${ys[i]}`} fill="none" stroke={hot ? "var(--accent)" : "var(--line-strong)"} strokeWidth={hot ? 2 : 1.25} />
              {i === 0 && (
                <>
                  <text x="222" y="120" fill="var(--fg-faint)" fontSize="11" fontFamily={sans}>
                    wraps
                  </text>
                  <text x="470" y={ys[0] - 8} fill="var(--fg-faint)" fontSize="11" fontFamily={sans}>
                    encrypts
                  </text>
                </>
              )}
            </g>
          );
        })}

        <g>
          <rect x="10" y="135" width="190" height="90" rx="6" fill="var(--ink-3)" stroke="var(--accent)" strokeOpacity="0.6" />
          <text x="26" y="168" fill="var(--fg)" fontSize="17" fontWeight="600" fontFamily={sans}>
            Master key
          </text>
          <text x="26" y="190" fill="var(--fg-muted)" fontSize="12" fontFamily={sans}>
            AES-256, never in the DB
          </text>
          <text x="26" y="208" fill="var(--fg-faint)" fontSize="11" fontFamily={mono}>
            MASTER_KEY=…
          </text>
        </g>

        {DOCS.map((d, i) => {
          const hot = active === d.id;
          const dim = active !== null && !hot;
          return (
            <g
              key={d.id}
              tabIndex={0}
              role="button"
              aria-label={`Highlight the key path for ${d.name}`}
              onMouseEnter={() => setActive(d.id)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(d.id)}
              onBlur={() => setActive(null)}
              opacity={dim ? 0.3 : 1}
              style={{ cursor: "pointer", outline: "none", transition: "opacity .2s" }}
            >
              <rect x="290" y={ys[i] - 24} width="160" height="48" rx="6" fill="var(--ink-2)" stroke={hot ? "var(--accent)" : "var(--line-strong)"} />
              <text x="304" y={ys[i] - 3} fill="var(--fg)" fontSize="13" fontFamily={mono}>
                {d.dek}
              </text>
              <text x="304" y={ys[i] + 14} fill="var(--fg-faint)" fontSize="11" fontFamily={sans}>
                stored wrapped
              </text>

              <rect x="550" y={ys[i] - 24} width="200" height="48" rx="6" fill="var(--ink-1)" stroke={hot ? "var(--accent)" : "var(--line-strong)"} />
              <text x="564" y={ys[i] - 3} fill="var(--fg)" fontSize="13" fontFamily={sans}>
                {d.name}
              </text>
              <text x="564" y={ys[i] + 14} fill="var(--fg-faint)" fontSize="11" fontFamily={mono}>
                {d.blob}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 text-sm text-fg-faint">Hover over a file to see which key protects it.</figcaption>
    </figure>
  );
}
