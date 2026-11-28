"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/admin", label: "Accounts" },
  { href: "/admin/audit", label: "Audit log" },
];

export function AdminTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Administration" className="flex gap-6 border-b border-line">
      {TABS.map((t) => {
        const on = path === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`group relative -mb-px pb-2.5 text-sm transition-colors ${on ? "font-medium text-fg" : "text-fg-muted hover:text-fg"}`}
          >
            {t.label}
            <span
              aria-hidden
              className={`absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-accent transition-transform duration-300 ${
                on ? "tab-grow scale-x-100" : "scale-x-0 opacity-40 group-hover:scale-x-100"
              }`}
            />
          </Link>
        );
      })}
    </nav>
  );
}
