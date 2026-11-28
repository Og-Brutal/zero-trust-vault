"use client";

import { useState } from "react";

// An example Argon2id hash in the exact format our database stores (not a real user's).
const PARTS = [
  { id: "alg", text: "$argon2id", label: "Algorithm", note: "Argon2id, the winner of the Password Hashing Competition. Resists both GPU cracking and side-channel attacks." },
  { id: "ver", text: "$v=19", label: "Version", note: "Argon2 version 1.3." },
  { id: "cost", text: "$m=65536,t=3,p=4", label: "Cost", note: "64 MiB of memory, 3 passes, 4 lanes. Every guess costs an attacker the same, which makes large-scale cracking slow." },
  { id: "salt", text: "$ZDhkYzNmYTEyM2Y0", label: "Salt", note: "16 random bytes, different for every user, so two people with the same password get different hashes." },
  { id: "hash", text: "$Qm9yZC1taW51dGVzLXEzLWRlbW8taGFzaA", label: "Hash", note: "The output. The password itself is never stored and can't be reversed from this." },
];

/** Hover/focus each part of a stored Argon2id hash to see what it means. */
export function PasswordHashAnatomy() {
  const [active, setActive] = useState("cost");
  const part = PARTS.find((p) => p.id === active)!;

  return (
    <div>
      <p className="rounded-md bg-[#1d2522] p-4 font-mono text-[13px] leading-relaxed break-all text-[#9fb3aa]">
        {PARTS.map((p) => (
          <button
            key={p.id}
            type="button"
            onMouseEnter={() => setActive(p.id)}
            onFocus={() => setActive(p.id)}
            onClick={() => setActive(p.id)}
            aria-pressed={active === p.id}
            className={`rounded-sm transition-colors ${active === p.id ? "bg-[#2c3b35] text-white" : "hover:text-[#d7e2dc]"}`}
          >
            {p.text}
          </button>
        ))}
      </p>
      <div key={part.id} className="swap-in mt-4" aria-live="polite">
        <p className="text-sm font-medium">{part.label}</p>
        <p className="mt-1 text-sm leading-relaxed text-fg-muted">{part.note}</p>
      </div>
    </div>
  );
}
