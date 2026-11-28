"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth";

/** Header links that switch to "My documents" once the user is signed in. */
export function AccountLinks() {
  const { user, loading } = useAuth();

  if (loading) return <div className="h-9 w-36" aria-hidden />;

  if (user) {
    return (
      <Link href="/vault" className="btn btn-primary py-2! text-sm!">
        My documents
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      <Link href="/login" className="hidden px-3 py-2 text-fg-muted hover:text-fg sm:block">
        Sign in
      </Link>
      <Link href="/register" className="btn btn-primary py-2! text-sm!">
        Create account
      </Link>
    </div>
  );
}
