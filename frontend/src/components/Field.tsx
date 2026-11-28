import type { InputHTMLAttributes, ReactNode } from "react";

export function Field({ label, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input
        {...props}
        className="mt-1.5 w-full rounded-md border border-line-strong bg-ink-2 px-3 py-2.5 text-fg transition-colors outline-none placeholder:text-fg-faint focus:border-accent focus:ring-3 focus:ring-accent-dim"
      />
      {hint && <span className="mt-1.5 block text-sm text-fg-faint">{hint}</span>}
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
