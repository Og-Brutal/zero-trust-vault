"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Segmented control with a pill that slides to the selected option. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className = "",
}: {
  options: { id: T; label: ReactNode; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);

  useEffect(() => {
    const place = () => {
      const el = wrap.current?.querySelector<HTMLElement>(`[data-seg="${value}"]`);
      if (el) setPill({ x: el.offsetLeft, w: el.offsetWidth });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [value, options]);

  return (
    <div ref={wrap} role="tablist" aria-label={label} className={`relative inline-flex rounded-lg border border-line bg-ink-1 p-1 text-sm ${className}`}>
      {pill && (
        <span
          aria-hidden
          className="absolute top-1 bottom-1 left-0 rounded-md bg-ink-2 shadow-sm ring-1 ring-line transition-[transform,width] duration-300 ease-[cubic-bezier(.3,1.3,.5,1)] motion-reduce:transition-none"
          style={{ width: pill.w, transform: `translateX(${pill.x}px)` }}
        />
      )}
      {options.map((o) => {
        const active = value === o.id;
        return (
          <button
            key={o.id}
            data-seg={o.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(o.id)}
            className={`relative z-10 rounded-md px-3.5 py-1.5 transition-colors duration-200 focus-visible:outline-offset-0 ${active ? "font-medium text-fg" : "text-fg-muted hover:text-fg"}`}
          >
            {o.label}
            {o.count !== undefined && (
              <span key={active ? "on" : "off"} className={`ml-1.5 inline-block tabular-nums ${active ? "node-pop text-accent" : "text-fg-faint"}`}>
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
