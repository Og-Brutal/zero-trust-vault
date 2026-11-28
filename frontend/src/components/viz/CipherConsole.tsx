"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sha256Hex, toHex } from "@/lib/bytes";
import { ScrambleHex } from "./ScrambleHex";

type Sealed = { nonce: Uint8Array; ct: Uint8Array };
type Verdict = "idle" | "authentic" | "rejected";

/**
 * Real AES-256-GCM in the browser (WebCrypto). A throwaway key is generated per
 * tab and never leaves it. The vault itself encrypts on the server with
 * per-document keys; this demo uses the same primitive.
 */
export function CipherConsole() {
  const [text, setText] = useState("Q3 board minutes, confidential");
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
    if (flip) data[0] ^= 0x01; // one bit changed "on disk"
    try {
      await crypto.subtle.decrypt({ name: "AES-GCM", iv: s.nonce as BufferSource }, key, data as BufferSource);
      setVerdict("authentic");
    } catch {
      setVerdict("rejected");
    }
  }, []);

  // Re-encrypt on every edit with a fresh nonce (a nonce must never repeat for the same key).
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
    <div className="panel">
      <label className="block p-5 pb-4">
        <span className="text-sm text-fg-muted">Type some text</span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 160))}
          rows={2}
          spellCheck={false}
          className="mt-2 w-full resize-none rounded-md border border-line bg-ink-1 px-3 py-2 text-lg text-fg outline-none focus:border-accent"
        />
      </label>

      <dl className="space-y-2.5 border-t border-line px-5 py-4 text-sm">
        <Row label="Key fingerprint">
          <span className="font-mono text-fg-muted">{fp || "…"}</span>
        </Row>
        <Row label="Nonce (12 bytes)">
          <span className="font-mono text-fg-muted">{sealed ? <ScrambleHex value={toHex(sealed.nonce)} /> : "…"}</span>
        </Row>
        <Row label="Ciphertext">
          <span className="block max-h-20 overflow-hidden font-mono text-fg-muted">
            {sealed ? <ScrambleHex value={bodyHex} highlight={tampered ? [0, 2] : undefined} duration={500} /> : "…"}
          </span>
        </Row>
        <Row label="Auth tag (16 bytes)">
          <span className="font-mono text-fg-muted">{sealed ? <ScrambleHex value={toHex(tag)} /> : "…"}</span>
        </Row>
      </dl>

      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3.5 text-sm ${
          verdict === "rejected" ? "border-danger/40 bg-danger-dim" : "border-line"
        }`}
      >
        <p aria-live="polite">
          {verdict === "authentic" && <span className="text-fg">Decrypts fine, tag is valid.</span>}
          {verdict === "rejected" && <span className="text-danger">Tag doesn&apos;t match, so decryption is refused.</span>}
          {verdict === "idle" && <span className="text-fg-faint">Encrypting…</span>}
        </p>
        <button type="button" onClick={toggleTamper} aria-pressed={tampered} className="btn btn-ghost py-1.5! text-sm!">
          {tampered ? "Undo" : "Flip one bit"}
        </button>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[9.5rem_1fr] sm:gap-3">
      <dt className="text-fg-faint">{label}</dt>
      <dd className="break-all">{children}</dd>
    </div>
  );
}
