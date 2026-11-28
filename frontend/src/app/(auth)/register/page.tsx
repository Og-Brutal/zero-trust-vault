"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Field, FormError, PasswordField } from "@/components/Field";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const USERNAME_RE = /^[a-z0-9_.-]{3,32}$/;

function checks(username: string, password: string) {
  return [
    { ok: password.length >= 12, label: "At least 12 characters", required: true },
    { ok: password.length > 0 && password.toLowerCase() !== username.trim().toLowerCase(), label: "Different from your username", required: true },
    { ok: /[a-z]/i.test(password) && /[^a-z]/i.test(password), label: "Letters plus numbers or symbols", required: false },
  ];
}

const STRENGTH = ["Too short", "Okay", "Good", "Strong"];

export default function RegisterPage() {
  const { user, loading, register } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [touched, setTouched] = useState({ username: false, confirm: false });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Single redirect point: runs once the user is known (on load or right after sign-up).
    if (!loading && user) router.replace("/vault");
  }, [loading, user, router]);

  const name = username.trim().toLowerCase();
  const nameOk = USERNAME_RE.test(name);
  const list = checks(username, password);
  const requiredOk = list.filter((c) => c.required).every((c) => c.ok);
  const score = password.length === 0 ? 0 : !requiredOk ? 1 : list[2].ok && password.length >= 16 ? 4 : list[2].ok ? 3 : 2;
  const matches = confirm.length > 0 && confirm === password;
  const canSubmit = nameOk && requiredOk && matches && !busy;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched({ username: true, confirm: true });
    if (!canSubmit) {
      setError(!nameOk ? "Pick a valid username first." : !requiredOk ? "Your password doesn't meet the rules yet." : "The two passwords don't match.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await register(name, password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't create the account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="serif text-4xl font-medium">Create your vault</h1>
      <p className="mt-2 text-fg-muted">A username and a long password is all we need.</p>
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
          onBlur={() => setTouched((t) => ({ ...t, username: true }))}
          invalid={touched.username && username.length > 0 && !nameOk}
          hint={
            touched.username && username.length > 0 && !nameOk
              ? "Use 3–32 lowercase letters, digits, dots, dashes or underscores."
              : "This is how people will share files with you."
          }
        />

        <div>
          <PasswordField
            label="Password"
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {password.length > 0 && (
            <div className="swap-in mt-3">
              <div className="flex items-center gap-3">
                <div className="flex flex-1 gap-1.5" aria-hidden>
                  {[1, 2, 3, 4].map((i) => (
                    <span
                      key={i}
                      className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                        i <= score ? (score === 1 ? "bg-danger" : score === 2 ? "bg-[#c08a2b]" : "bg-accent") : "bg-ink-3"
                      }`}
                    />
                  ))}
                </div>
                <span className={`w-16 text-right text-xs font-medium ${score <= 1 ? "text-danger" : score === 2 ? "text-[#9a6a12]" : "text-accent"}`}>
                  {STRENGTH[Math.max(0, score - 1)]}
                </span>
              </div>
              <ul className="mt-3 space-y-1 text-sm">
                {list.map((c) => (
                  <li key={c.label} className={`flex items-center gap-2 transition-colors ${c.ok ? "text-accent" : "text-fg-faint"}`}>
                    <span aria-hidden className="w-3 text-center">{c.ok ? "✓" : "○"}</span>
                    {c.label}
                    {!c.required && <span className="text-xs text-fg-faint">(recommended)</span>}
                    <span className="sr-only">{c.ok ? "done" : "not yet"}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <PasswordField
          label="Repeat password"
          name="confirm"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
          invalid={touched.confirm && confirm.length > 0 && !matches}
          hint={matches ? <span className="text-accent">✓ Passwords match</span> : touched.confirm && confirm.length > 0 ? "The passwords don't match." : undefined}
        />

        <FormError message={error} />
        <button type="submit" disabled={busy} className="btn btn-primary w-full justify-center py-3! disabled:opacity-60">
          {busy ? "Creating your account…" : "Create account"}
        </button>
        <p className="text-center text-sm text-fg-muted">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </div>
    </>
  );
}
