"use client";

import { useState } from "react";

const ACTIONS = ["view", "download", "edit", "share", "revoke", "delete", "audit"] as const;
type Action = (typeof ACTIONS)[number];

const ROLES: { id: string; label: string; allow: Action[]; note: string; check: string }[] = [
  {
    id: "owner",
    label: "Owner",
    allow: ["view", "download", "edit", "share", "revoke", "delete"],
    note: "Full control of their own document — and nothing else.",
    check: 'perm = permissions[doc, user]\nrequire(perm.role == "owner")',
  },
  {
    id: "editor",
    label: "Editor",
    allow: ["view", "download", "edit"],
    note: "Can replace contents. A new data key is generated on every edit.",
    check: 'require(perm.role in {"owner","editor"})',
  },
  {
    id: "viewer",
    label: "Viewer",
    allow: ["view", "download"],
    note: "Read-only. Edit, share and delete are refused by the server, not just hidden.",
    check: 'require(perm.role in {"owner","editor","viewer"})',
  },
  {
    id: "admin",
    label: "Admin",
    allow: ["audit"],
    note: "Investigates the audit ledger and manages accounts. Cannot open documents unless shared — least privilege.",
    check: 'require(user.role == "admin")  # audit only\n# no implicit document access',
  },
  {
    id: "revoked",
    label: "Revoked",
    allow: [],
    note: "Every request fails from the moment of revocation. Copies already downloaded cannot be recalled.",
    check: "perm = None  →  403 + audit(DENIED)",
  },
];

/** Interactive role × action matrix mirroring the server-side authorization policy. */
export function AccessMatrix() {
  const [roleId, setRoleId] = useState("viewer");
  const role = ROLES.find((r) => r.id === roleId)!;

  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="overflow-x-auto scroll-x">
        <table className="w-full min-w-[34rem] border-collapse text-left">
          <caption className="sr-only">Permissions by role. Select a role to see the server check.</caption>
          <thead>
            <tr>
              <th scope="col" className="w-32 pb-4" />
              {ACTIONS.map((a) => (
                <th key={a} scope="col" className="pb-4 text-center font-mono text-[10px] font-normal tracking-widest text-fg-faint uppercase">
                  {a}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROLES.map((r) => {
              const sel = r.id === roleId;
              return (
                <tr
                  key={r.id}
                  className={`border-t border-line transition-colors duration-300 ${sel ? "bg-ink-3" : "hover:bg-ink-2"}`}
                >
                  <th scope="row" className="py-0">
                    <button
                      type="button"
                      onClick={() => setRoleId(r.id)}
                      aria-pressed={sel}
                      className={`w-full py-4 pl-3 text-left font-display text-lg tracking-tight transition-colors ${
                        sel ? "text-fg" : "text-fg-muted hover:text-fg"
                      }`}
                    >
                      <span
                        className={`mr-3 inline-block h-3 w-[2px] align-middle transition-colors ${sel ? "bg-signal" : "bg-transparent"}`}
                      />
                      {r.label}
                    </button>
                  </th>
                  {ACTIONS.map((a) => {
                    const ok = r.allow.includes(a);
                    return (
                      <td key={a} className="text-center">
                        <span className="sr-only">{ok ? "allowed" : "denied"}</span>
                        <span
                          aria-hidden
                          className={`inline-block transition-all duration-300 ${
                            ok
                              ? `size-2.5 rotate-45 ${sel ? "bg-signal shadow-[0_0_12px_var(--signal)]" : "bg-fg-muted"}`
                              : `h-px w-3 ${sel ? "bg-flare/70" : "bg-fg-faint/40"}`
                          }`}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <aside aria-live="polite" className="border-l border-line pl-6 max-w-xl">
        <p className="eyebrow">Server check · {role.label}</p>
        <p className="mt-4 text-[15px] leading-relaxed text-fg-muted">{role.note}</p>
        <pre className="mt-6 whitespace-pre-wrap break-words bg-ink-1 p-4 font-mono text-[12px] leading-relaxed text-ion" style={{ borderRadius: "var(--radius)" }}>
          {role.check}
        </pre>
        <p className="mt-4 font-mono text-[11px] text-fg-faint">Evaluated on every request. Default: deny.</p>
      </aside>
    </div>
  );
}
