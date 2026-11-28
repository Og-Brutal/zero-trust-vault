"use client";

import { useEffect, useRef, useState } from "react";

const HEX = "0123456789abcdef";

/** Resolves a new hex value left-to-right, so a change in ciphertext/hash is visible. */
export function ScrambleHex({
  value,
  duration = 350,
  highlight,
}: {
  value: string;
  duration?: number;
  /** char indexes [start, end) to mark as changed */
  highlight?: [number, number];
}) {
  const [shown, setShown] = useState(value);
  const raf = useRef<number>(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const span = reduce ? 0 : duration;
    const start = performance.now();
    const tick = (now: number) => {
      const p = span === 0 ? 1 : Math.min(1, (now - start) / span);
      const settled = Math.floor(p * value.length);
      let out = value.slice(0, settled);
      for (let i = settled; i < value.length; i++) out += HEX[(Math.random() * 16) | 0];
      setShown(out);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [value, duration]);

  if (!highlight) return <>{shown}</>;
  const [a, b] = highlight;
  return (
    <>
      {shown.slice(0, a)}
      <mark className="rounded-sm bg-danger-dim text-danger">{shown.slice(a, b)}</mark>
      {shown.slice(b)}
    </>
  );
}
