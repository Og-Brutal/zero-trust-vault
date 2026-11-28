"use client";

import { useState } from "react";

const ACTIONS = ["View", "Download", "Edit", "Share", "Revoke", "Delete", "Audit log"] as const;
type Action = (typeof ACTIONS)[number];

const ROLES: { id: string; label: string; allow: Action[]; note: string; check: string }[] = [
  {
    id: "owner",
    label: "Owner",
    allow: ["View", "Download", "Edit", "Share", "Revoke", "Delete"],
    note: "The person who uploaded the file. Full control over that file only.",
    check: 'perm = permissions[doc, user]\nrequire(perm.role == "owner")',
  },
  {
    id: "editor",
    label: "Editor",
    allow: ["View", "Download", "Edit"],
    note: "Can upload a new version. We generate a new data key on every edit.",
    check: 'require(perm.role in ("owner", "editor"))',
  },
  {
    id: "viewer",
    label: "Viewer",
    allow: ["View", "Download"],
    note: "Read-only. If a viewer calls the edit or delete endpoint directly, the server returns 403.",
    check: 'require(perm.role in ("owner", "editor", "viewer"))',
  },
  {
    id: "admin",
    label: "Admin",
    allow: ["Audit log"],
    note: "Manages accounts and reads the audit log. An admin can't open a document unless someone shares it with them.",
    check: 'require(user.role == "admin")  # audit log only',
  },
  {
    id: "revoked",
    label: "Revoked user",
    allow: [],
    note: "Blocked from the moment access is revoked. We can't take back a copy they already downloaded.",
    check: "perm is None  ->  403, logged as DENIED",
  },
];

/** Role × action table that mirrors the server-side permission checks. */
export function AccessMatrix() {
  const [roleId, setRoleId] = useState("viewer");
  const role = ROLES.find((r) => r.id === roleId)!;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="scroll-x overflow-x-auto">
        <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
          <caption className="sr-only">Permissions by role. Click a role to see the server check.</caption>
          <thead>
            <tr className="text-fg-faint">
              <th scope="col" className="pb-3 font-normal">Role</th>
              {ACTIONS.map((a) => (
                <th key={a} scope="col" className="pb-3 text-center font-normal">
                  {a}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROLES.map((r) => {
              const sel = r.id === roleId;
              return (
                <tr key={r.id} className={`border-t border-line ${sel ? "bg-ink-3" : ""}`}>
                  <th scope="row" className="py-0 font-normal">
                    <button
                      type="button"
                      onClick={() => setRoleId(r.id)}
                      aria-pressed={sel}
                      className={`w-full py-3 pr-3 pl-2 text-left ${sel ? "font-medium text-fg" : "text-fg-muted hover:text-fg"}`}
                    >
                      {r.label}
                    </button>
                  </th>
                  {ACTIONS.map((a) => {
                    const ok = r.allow.includes(a);
                    return (
                      <td key={a} className={`text-center ${ok ? (sel ? "text-accent" : "text-fg") : "text-fg-faint/50"}`}>
                        <span aria-hidden>{ok ? "✓" : "–"}</span>
                        <span className="sr-only">{ok ? "allowed" : "not allowed"}</span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <aside aria-live="polite" className="text-sm">
        <p className="font-medium">{role.label}</p>
        <p className="mt-2 leading-relaxed text-fg-muted">{role.note}</p>
        <p className="mt-5 text-fg-faint">Check in the backend:</p>
        <pre className="mt-1.5 rounded-md bg-ink-1 p-3 font-mono text-[12px] leading-relaxed break-words whitespace-pre-wrap text-fg-muted">
          {role.check}
        </pre>
      </aside>
    </div>
  );
}
