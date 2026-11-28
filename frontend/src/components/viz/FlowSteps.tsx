"use client";

import { useState } from "react";

const STEPS = [
  {
    title: "Sign in",
    text: "We compare your password with an Argon2id hash. The session token goes into an HttpOnly cookie, so page scripts can't read it.",
    code: 'argon2.verify(user.password_hash, password)\nset_cookie("session", jwt, httponly=True, samesite="strict")',
  },
  {
    title: "Upload",
    text: "The file arrives at the API. Before anything else, the server checks who you are, the file size and the file type.",
    code: "user = current_user(request)\nif len(data) > MAX_UPLOAD: raise 413",
  },
  {
    title: "Encrypt",
    text: "We create a new random 256-bit key just for this file and encrypt the file with AES-256-GCM. Then we encrypt that key with the master key.",
    code: "dek = AESGCM.generate_key(256)\nnonce = os.urandom(12)\nblob = AESGCM(dek).encrypt(nonce, data, None)\nwrapped = wrap(master_key, dek)",
  },
  {
    title: "Store",
    text: "The encrypted file is saved under a random name. The real filename, its SHA-256 hash and the wrapped key go into SQLite.",
    code: 'path = STORAGE / f"{uuid4()}.bin"\ndb.add(Document(name, sha256, wrapped, nonce))',
  },
  {
    title: "Share",
    text: "The owner gives another user viewer or editor access. That's one row in the permissions table, and deleting the row revokes access straight away.",
    code: 'db.add(Permission(doc, user=bilal, role="viewer"))',
  },
  {
    title: "Download",
    text: "Permissions are checked again on every request. Then we unwrap the key, decrypt, and check the GCM tag and the SHA-256 hash.",
    code: 'require(doc, user, "view")\ndata = AESGCM(unwrap(wrapped)).decrypt(nonce, blob, None)',
  },
  {
    title: "Log",
    text: "Every step above, including denied attempts, is added to the hash-chained audit log.",
    code: 'audit.append(user, "DOWNLOAD", doc)  # hmac(prev_hash + row)',
  },
];

/** Step-by-step walk through the life of a document. */
export function FlowSteps() {
  const [i, setI] = useState(2);
  const step = STEPS[i];

  return (
    <div className="grid gap-8 md:grid-cols-[15rem_1fr] lg:gap-14">
      <ol className="relative" aria-label="Steps">
        <span aria-hidden className="absolute top-6 bottom-6 left-[15px] w-px bg-line-strong" />
        {STEPS.map((s, n) => {
          const on = n === i;
          const done = n < i;
          return (
            <li key={s.title} className="relative">
              <button
                type="button"
                onClick={() => setI(n)}
                aria-current={on ? "step" : undefined}
                className="group flex w-full items-center gap-4 rounded-md py-2 pr-3 text-left"
              >
                <span
                  className={`relative z-10 grid size-8 shrink-0 place-items-center rounded-full border text-sm tabular-nums transition-colors duration-200 ${
                    on
                      ? "border-accent bg-accent text-white"
                      : done
                        ? "border-accent/40 bg-ink-2 text-accent"
                        : "border-line-strong bg-ink-0 text-fg-faint group-hover:border-fg-faint"
                  }`}
                >
                  {n + 1}
                </span>
                <span className={`transition-colors ${on ? "font-medium text-fg" : "text-fg-muted group-hover:text-fg"}`}>
                  {s.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div key={i} className="swap-in panel flex flex-col p-6 sm:p-8" aria-live="polite">
        <p className="text-sm text-fg-faint">
          Step {i + 1} of {STEPS.length}
        </p>
        <h3 className="serif mt-1 text-3xl font-medium">{step.title}</h3>
        <p className="mt-4 max-w-xl leading-relaxed text-fg-muted">{step.text}</p>
        <pre className="mt-6 overflow-x-auto rounded-md bg-[#1d2522] p-4 font-mono text-[13px] leading-relaxed text-[#d7e2dc]">
          {step.code}
        </pre>
        <div className="mt-6 flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => setI((n) => Math.max(0, n - 1))}
            disabled={i === 0}
            className="text-sm text-fg-muted hover:text-fg disabled:opacity-30"
          >
            ← Previous
          </button>
          <button
            type="button"
            onClick={() => setI((n) => Math.min(STEPS.length - 1, n + 1))}
            disabled={i === STEPS.length - 1}
            className="btn btn-primary py-2! text-sm!"
          >
            Next step →
          </button>
        </div>
      </div>
    </div>
  );
}
