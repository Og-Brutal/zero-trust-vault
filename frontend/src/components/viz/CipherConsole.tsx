"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sha256Hex, toHex } from "@/lib/bytes";
import { ScrambleHex } from "./ScrambleHex";

type Sealed = { nonce: Uint8Array; ct: Uint8Array };
type Verdict = "idle" | "authentic" | "rejected";

/**
 * Real AES-256-GCM in the browser (WebCrypto) as a teaching surface.
 * A throwaway key is generated per tab and never leaves it. The actual vault
 * encrypts on the server with per-document keys; this mirrors the same primitive.
 */
export function CipherConsole() {
  const [text, setText] = useState("Q3 board minutes — strictly confidential");
  const [sealed, setSealed] = useState<Sealed | null>(null);
  const [fp, setFp] = useState("");
  const [tampered, setTampered] = useState(false);
  const [verdict, setVerdict] = useState<Verdict>("idle");
  const keyRef = useRef<CryptoKey | null>(null);

  useEffect(() => {
    (async () => {
      const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
      keyRef.current = key;
      const raw = await crypto.subtle.exportKey("raw", key);
      setFp((await sha256Hex(toHex(raw))).slice(0, 16));
    })();
  }, []);

  const verify = useCallback(async (s: Sealed, flip: boolean) => {
    const key = keyRef.current;
    if (!key) return;
    const data = new Uint8Array(s.ct);
    if (flip) data[0] ^= 0x01; // a single bit changed "on disk"
    try {
      await crypto.subtle.decrypt({ name: "AES-GCM", iv: s.nonce as BufferSource }, key, data as BufferSource);
      setVerdict("authentic");
    } catch {
      setVerdict("rejected");
    }
  }, []);

  // Re-seal on every edit (debounced). Fresh nonce each time — never reuse a nonce with a key.
  useEffect(() => {
    const id = setTimeout(async () => {
      const key = keyRef.current;
      if (!key) return;
      const nonce = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(
        await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, new TextEncoder().encode(text)),
      );
      const s = { nonce, ct };
      setSealed(s);
      setTampered(false);
      verify(s, false);
    }, 160);
    return () => clearTimeout(id);
  }, [text, fp, verify]);

  const toggleTamper = () => {
    if (!sealed) return;
    const next = !tampered;
    setTampered(next);
    verify(sealed, next);
  };

  const body = sealed ? sealed.ct.slice(0, -16) : new Uint8Array();
  const tag = sealed ? sealed.ct.slice(-16) : new Uint8Array();
  const bodyHex = (() => {
    if (!sealed) return "";
    const b = new Uint8Array(body);
    if (tampered && b.length) b[0] ^= 0x01;
    return toHex(b);
  })();

  return (
    <div className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-5 py-3">
        <span className="eyebrow whitespace-nowrap">Live seal · AES-256-GCM</span>
        <span className="font-mono text-[11px] text-fg-faint">
          key fp <span className="text-ion">{fp || "…"}</span>
        </span>
      </div>

      <label className="block px-5 pt-5">
        <span className="eyebrow">Plaintext</span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 160))}
          rows={2}
          spellCheck={false}
          className="mt-2 w-full resize-none bg-transparent font-display text-2xl leading-tight tracking-tight text-fg outline-none placeholder:text-fg-faint"
          placeholder="Type something secret…"
        />
      </label>

      <div className="relative mx-5 my-4 h-px bg-line">
        <span className="absolute -top-2.5 left-0 bg-ink-2 pr-3 font-mono text-[10px] tracking-widest text-fg-faint uppercase">
          ↓ encrypt(key, nonce)
        </span>
      </div>

      <dl className="space-y-3 px-5 pb-5 font-mono text-[12px] leading-relaxed">
        <div className="grid grid-cols-[4.5rem_1fr] gap-3">
          <dt className="text-fg-faint">nonce</dt>
          <dd className="break-all text-amber">{sealed ? <ScrambleHex value={toHex(sealed.nonce)} /> : "…"}</dd>
        </div>
        <div className="grid grid-cols-[4.5rem_1fr] gap-3">
          <dt className="text-fg-faint">cipher</dt>
          <dd className="max-h-24 overflow-hidden break-all text-fg-muted">
            {sealed ? <ScrambleHex value={bodyHex} highlight={tampered ? [0, 2] : undefined} duration={600} /> : "…"}
          </dd>
        </div>
        <div className="grid grid-cols-[4.5rem_1fr] gap-3">
          <dt className="text-fg-faint">tag</dt>
          <dd className="break-all text-ion">{sealed ? <ScrambleHex value={toHex(tag)} /> : "…"}</dd>
        </div>
      </dl>

      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4 transition-colors duration-500 ${
          verdict === "rejected" ? "border-flare/40 bg-flare-dim" : "border-line bg-ink-1/60"
        }`}
      >
        <p aria-live="polite" className="font-mono text-[12px]">
          {verdict === "authentic" && <span className="text-signal">● decrypt → tag valid · contents authentic</span>}
          {verdict === "rejected" && <span className="text-flare">✕ tag mismatch · tampering detected, decryption refused</span>}
          {verdict === "idle" && <span className="text-fg-faint">sealing…</span>}
        </p>
        <button
          type="button"
          onClick={toggleTamper}
          aria-pressed={tampered}
          className="font-mono text-[11px] tracking-wider text-fg-muted uppercase underline decoration-line-strong underline-offset-4 transition-colors hover:text-flare hover:decoration-flare"
        >
          {tampered ? "Restore byte" : "Flip one bit"}
        </button>
      </div>
    </div>
  );
}
