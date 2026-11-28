"use client";

import { useState, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";

const inputClass =
  "w-full rounded-md border border-line-strong bg-ink-2 px-3 py-2.5 text-fg transition-colors outline-none placeholder:text-fg-faint focus:border-accent focus:ring-3 focus:ring-accent-dim";

// ComponentProps<"input"> includes `ref` (React 19 passes it as a normal prop).
type FieldProps = ComponentProps<"input"> & { label: string; hint?: ReactNode; invalid?: boolean };

export function Field({ label, hint, invalid, ...props }: FieldProps) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input {...props} aria-invalid={invalid || undefined} className={`mt-1.5 ${inputClass} ${invalid ? "border-danger/60" : ""}`} />
      {hint && <span className={`mt-1.5 block text-sm ${invalid ? "text-danger" : "text-fg-faint"}`}>{hint}</span>}
    </label>
  );
}

/** Password input with a show/hide toggle and a Caps Lock warning. */
export function PasswordField({ label, hint, invalid, ...props }: FieldProps) {
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);
  const checkCaps = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.("CapsLock") ?? false);

  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <span className="relative mt-1.5 block">
        <input
          {...props}
          type={visible ? "text" : "password"}
          onKeyDown={checkCaps}
          onKeyUp={checkCaps}
          onBlur={() => setCaps(false)}
          aria-invalid={invalid || undefined}
          className={`${inputClass} pr-16 ${invalid ? "border-danger/60" : ""}`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 px-3 text-sm text-fg-muted hover:text-fg"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </span>
      {caps && <span className="swap-in mt-1.5 block text-sm text-[#9a6a12]">Caps Lock is on.</span>}
      {hint && <span className={`mt-1.5 block text-sm ${invalid ? "text-danger" : "text-fg-faint"}`}>{hint}</span>}
    </label>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="swap-in rounded-md border border-danger/30 bg-danger-dim px-3 py-2.5 text-sm text-danger">
      {message}
    </p>
  );
}
