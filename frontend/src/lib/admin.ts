import { api } from "./api";

export type AdminUser = {
  id: string;
  username: string;
  role: "user" | "admin";
  created_at: string;
  is_active: boolean;
  documents: number;
};

export const listUsers = () => api<AdminUser[]>("/admin/users");
export const setUserActive = (id: string, active: boolean) =>
  api<AdminUser>(`/admin/users/${encodeURIComponent(id)}/${active ? "enable" : "disable"}`, { method: "POST" });
