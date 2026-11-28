"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AuthShell } from "@/components/AuthShell";
import { Field, FormError } from "@/components/Field";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const USERNAME_RE = /^[a-z0-9_.-]{3,32}$/;

function checks(username: string, password: string) {
  return [
    { ok: password.length >= 12, label: "At least 12 characters" },
    { ok: password.length > 0 && password.toLowerCase() !== username.toLowerCase(), label: "Not the same as your username" },
    { ok: /[a-z]/i.test(password) && /[^a-z]/i.test(password), label: "Mix letters with numbers or symbols (recommended)" },
  ];
}

export default function RegisterPage() {
  const { user, loading, register } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Single redirect point: runs once the user is known (on load or right after sign-in).
    if (!loading && user) router.replace("/vault");
  }, [loading, user, router]);

  const list = checks(username, password);
  const score = list.filter((c) => c.ok).length;
  const nameOk = USERNAME_RE.test(username.trim().toLowerCase());
  const canSubmit = nameOk && list[0].ok && list[1].ok && password === confirm && !busy;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);
    setBusy(true);
    try {
      await register(username.trim().toLowerCase(), password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't create the account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Create account"
      intro="Pick a username and a long password. You'll be a regular user."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field
          label="Username"
          name="username"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          hint={username && !nameOk ? "3–32 characters: lowercase letters, digits, dot, dash or underscore." : undefined}
        />
        <div>
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div className="mt-2.5 flex gap-1.5" aria-hidden>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                  i < score ? (score === 3 ? "bg-accent" : "bg-[#c08a2b]") : "bg-ink-3"
                }`}
              />
            ))}
          </div>
          <ul className="mt-3 space-y-1 text-sm">
            {list.map((c) => (
              <li key={c.label} className={`flex items-center gap-2 transition-colors ${c.ok ? "text-accent" : "text-fg-faint"}`}>
                <span aria-hidden className="w-3">{c.ok ? "✓" : "·"}</span>
                {c.label}
                <span className="sr-only">{c.ok ? "(done)" : "(not yet)"}</span>
              </li>
            ))}
          </ul>
        </div>
        <Field
          label="Repeat password"
          name="confirm"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          hint={confirm && confirm !== password ? "The passwords don't match." : undefined}
        />
        <FormError message={error} />
        <button type="submit" disabled={!canSubmit} className="btn btn-primary w-full justify-center disabled:opacity-50">
          {busy ? "Creating account…" : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}
