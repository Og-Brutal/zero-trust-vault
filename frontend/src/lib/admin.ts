import { api } from "./api";

export type AdminUser = {
  id: string;
  username: string;
  role: "user" | "admin";
  created_at: string;
  is_active: boolean;
  documents: number;
};

export type AuditEntry = {
  id: number;
  ts: string;
  user_id: string | null;
  username: string | null;
  action: string;
  target: string | null;
  result: "ok" | "fail" | "denied";
  ip: string | null;
  details: string | null;
  prev_hash: string;
  entry_hash: string;
};

export type ChainReport = { ok: boolean; checked: number; broken_at: number | null; reason: string | null };

export type Suspicious = {
  username: string;
  failed_logins: number;
  denied: number;
  integrity_failures: number;
  last_seen: string;
  reasons: string[];
};

export const listUsers = () => api<AdminUser[]>("/admin/users");
export const setUserActive = (id: string, active: boolean) =>
  api<AdminUser>(`/admin/users/${encodeURIComponent(id)}/${active ? "enable" : "disable"}`, { method: "POST" });

export function listAudit(filters: { action?: string; username?: string; result?: string; before_id?: number; limit?: number }) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v !== undefined && v !== "") q.set(k, String(v));
  return api<AuditEntry[]>(`/admin/audit?${q}`);
}
export const verifyChain = () => api<ChainReport>("/admin/audit/verify");
export const listSuspicious = () => api<Suspicious[]>("/admin/audit/suspicious");

export const AUDIT_ACTIONS = [
  "LOGIN_OK",
  "LOGIN_FAIL",
  "LOGOUT",
  "REGISTER",
  "UPLOAD",
  "DOWNLOAD",
  "UPDATE",
  "DELETE",
  "SHARE",
  "REVOKE",
  "VERIFY",
  "ACCESS_DENIED",
  "INTEGRITY_FAIL",
  "USER_DISABLED",
  "USER_ENABLED",
  "AUDIT_VERIFY",
  "ADMIN_CREATED",
];
