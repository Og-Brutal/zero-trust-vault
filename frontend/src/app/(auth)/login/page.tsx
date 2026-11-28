"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Field, FormError, PasswordField } from "@/components/Field";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Single redirect point: runs once the user is known (on load or right after sign-in).
    if (!loading && user) router.replace("/vault");
  }, [loading, user, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Enter your username and password.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await login(username, password);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Sign-in failed.";
      setError(err instanceof ApiError && err.status === 401 ? `${msg}. Check both and try again.` : msg);
      setPassword("");
      passwordRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="serif text-4xl font-medium">Welcome back</h1>
      <p className="mt-2 text-fg-muted">Sign in to open your documents.</p>
      <div className="mt-7">
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field
          label="Username"
          name="username"
          autoComplete="username"
          autoFocus
          autoCapitalize="none"
          spellCheck={false}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <PasswordField
          ref={passwordRef}
          label="Password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <FormError message={error} />
        <button type="submit" disabled={busy} className="btn btn-primary w-full justify-center py-3! disabled:opacity-60">
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <p className="text-center text-sm text-fg-muted">
          No account yet?{" "}
          <Link href="/register" className="font-medium text-accent hover:underline">
            Create one, it takes a minute
          </Link>
        </p>
      </form>
    </div>
    </>
  );
}
