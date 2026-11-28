import { api, API_URL, ApiError, readDetail } from "./api";

export type Doc = {
  id: string;
  filename: string;
  content_type: string;
  size: number;
  sha256: string;
  owner_id: string;
  owner_username: string;
  my_role: Role;
  shared_with: number;
  created_at: string;
  updated_at: string;
};

export type Role = "owner" | "editor" | "viewer";

export type Grant = {
  user_id: string;
  username: string;
  role: Role;
  granted_at: string;
  expires_at: string | null;
};

const enc = encodeURIComponent;

export const listDocuments = () => api<Doc[]>("/documents");
export const deleteDocument = (id: string) => api<void>(`/documents/${enc(id)}`, { method: "DELETE" });
export const listPermissions = (id: string) => api<Grant[]>(`/documents/${enc(id)}/permissions`);
export const shareDocument = (id: string, username: string, role: "viewer" | "editor", expiresInDays: number | null) =>
  api<Grant>(`/documents/${enc(id)}/share`, {
    method: "POST",
    body: expiresInDays ? { username, role, expires_in_days: expiresInDays } : { username, role },
  });
export type VerifyResult = { ok: boolean; checked_at: string; sha256: string; reason: string | null };
export const verifyDocument = (id: string) => api<VerifyResult>(`/documents/${enc(id)}/verify`);
export const revokeAccess =(id: string, userId: string) =>
  api<void>(`/documents/${enc(id)}/share/${enc(userId)}`, { method: "DELETE" });

/** Upload a new file (POST) or a new version of an existing one (PUT), with real progress events. */
export function uploadDocument(file: File, onProgress: (fraction: number) => void, replaceId?: string): Promise<Doc> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(replaceId ? "PUT" : "POST", replaceId ? `${API_URL}/documents/${enc(replaceId)}` : `${API_URL}/documents`);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data: { detail?: unknown } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as Doc);
      else reject(new ApiError(xhr.status, readDetail(data.detail as never, xhr.status)));
    };
    xhr.onerror = () => reject(new ApiError(0, "Can't reach the server. Is the backend running?"));
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

/** Fetch the decrypted file and hand it to the browser as a download. Nothing is cached. */
export async function downloadDocument(doc: Doc): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/documents/${encodeURIComponent(doc.id)}/download`, { credentials: "include", cache: "no-store" });
  } catch {
    throw new ApiError(0, "Can't reach the server. Is the backend running?");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, readDetail(data.detail, res.status));
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = doc.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function timeAgo(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
}

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i > 0 ? name.slice(i + 1).toUpperCase().slice(0, 4) : "FILE";
}

export const ACCEPT = ".pdf,.txt,.md,.csv,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.gif,.webp,.zip";
export const MAX_MB = 10;
