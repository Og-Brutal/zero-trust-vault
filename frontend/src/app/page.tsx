"use client";

import { useEffect, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function Home() {
  const [status, setStatus] = useState<"checking" | "ok" | "down">("checking");

  useEffect(() => {
    fetch(`${API_URL}/health`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setStatus(d.status === "ok" ? "ok" : "down"))
      .catch(() => setStatus("down"));
  }, []);

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-6">
      <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center">
        <h1 className="text-3xl font-bold">🔐 Zero-Trust Vault</h1>
        <p className="mt-2 text-slate-400">Secure Document Management System</p>
        <p className="mt-6 text-sm">
          Backend:{" "}
          <span
            className={
              status === "ok" ? "text-emerald-400" : status === "down" ? "text-red-400" : "text-slate-400"
            }
          >
            {status === "ok" ? "online" : status === "down" ? "offline" : "checking…"}
          </span>
        </p>
      </div>
    </main>
  );
}
