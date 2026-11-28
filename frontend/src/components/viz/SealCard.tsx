"use client";

import { useEffect, useState } from "react";
import { toHex } from "@/lib/bytes";

const MEMO = {
  title: "Board minutes, Q3",
  lines: [
    "Revenue up 12% on last quarter.",
    "Hiring freeze lifted for the platform team.",
    "Office move approved for March.",
  ],
};

/**
 * Hero file card. Front: the document as the owner sees it. Back: what is
 * actually written to disk, i.e. real AES-256-GCM ciphertext of the same text,
 * produced in the browser with WebCrypto.
 */
export function SealCard() {
  const [flipped, setFlipped] = useState(false);
  const [cipher, setCipher] = useState({ nonce: "", body: "" });

  useEffect(() => {
    (async () => {
      const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
      const nonce = crypto.getRandomValues(new Uint8Array(12));
      const plain = new TextEncoder().encode([MEMO.title, ...MEMO.lines].join("\n").repeat(3));
      const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, plain);
      setCipher({ nonce: toHex(nonce), body: toHex(ct) });
    })();
  }, []);

  return (
    <div className="group relative mx-auto w-full max-w-md">
      {/* paper stack behind the card; fans out a little on hover */}
      <div aria-hidden className="absolute inset-x-0 top-0 h-[22rem]">
        <div className="panel absolute inset-0 translate-x-3 translate-y-3 rotate-[3deg] transition-transform duration-500 group-hover:translate-x-5 group-hover:rotate-[6deg]" />
        <div className="panel absolute inset-0 translate-x-1.5 translate-y-1.5 rotate-[1.5deg] transition-transform duration-500 group-hover:rotate-[3deg]" />
      </div>

      <div className="relative [perspective:1400px]">
        <div
          className="relative h-[22rem] transition-transform duration-700 [transform-style:preserve-3d]"
          style={{ transform: flipped ? "rotateY(180deg)" : "none", transitionTimingFunction: "var(--ease)" }}
        >
          {/* Front: original document */}
          <article
            aria-hidden={flipped}
            className="panel absolute inset-0 flex flex-col p-7 [backface-visibility:hidden]"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-fg-faint">q3-minutes.pdf · 84 KB</p>
                <h3 className="serif mt-1 text-2xl font-medium">{MEMO.title}</h3>
              </div>
              <span className="rotate-[-8deg] rounded border-2 border-danger/70 px-2 py-0.5 text-xs font-semibold tracking-wide text-danger/80">
                Confidential
              </span>
            </div>
            <ul className="mt-6 space-y-3 text-[15px] leading-relaxed text-fg-muted">
              {MEMO.lines.map((l) => (
                <li key={l} className="border-b border-dashed border-line pb-3">
                  {l}
                </li>
              ))}
            </ul>
            <p className="mt-auto text-sm text-fg-faint">Owner: ayesha · Shared with: bilal (viewer)</p>
          </article>

          {/* Back: stored ciphertext */}
          <article
            aria-hidden={!flipped}
            className="absolute inset-0 flex flex-col overflow-hidden rounded-[var(--radius)] bg-[#1d2522] p-7 text-[#d7e2dc] shadow-xl [backface-visibility:hidden] [transform:rotateY(180deg)]"
          >
            <p className="text-sm text-[#9fb3aa]">storage/5c1e9a…7b.bin</p>
            <h3 className="serif mt-1 text-2xl font-medium text-white">What&apos;s on disk</h3>
            <p className="mt-4 text-xs text-[#9fb3aa]">
              nonce <span className="font-mono text-[#d7e2dc]">{cipher.nonce}</span>
            </p>
            <p className="mt-3 line-clamp-[9] font-mono text-[12px] leading-relaxed break-all text-[#b9cbc3]">{cipher.body}</p>
            <p className="mt-auto pt-4 text-sm text-[#9fb3aa]">AES-256-GCM · key stored wrapped in SQLite</p>
          </article>
        </div>
      </div>

      <div className="relative mt-6 flex items-center justify-between gap-4">
        <p aria-live="polite" className="text-sm text-fg-muted">
          {flipped ? "This is all someone sees if they copy the storage folder." : "What the owner sees after signing in."}
        </p>
        <button type="button" onClick={() => setFlipped((f) => !f)} className="btn btn-ghost shrink-0" aria-pressed={flipped}>
          {flipped ? "Show original" : "Show stored file"}
        </button>
      </div>
    </div>
  );
}
