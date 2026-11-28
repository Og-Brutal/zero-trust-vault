"use client";

import { useEffect, useRef, useState } from "react";

const HEX = "0123456789abcdef";

/**
 * Resolves a hex string left-to-right out of random noise. Used whenever
 * ciphertext or a hash changes, so the user *sees* new bytes being produced.
 */
export function ScrambleHex({
  value,
  duration = 450,
  highlight,
  className = "",
}: {
  value: string;
  duration?: number;
  /** char indexes [start, end) to render in the danger colour */
  highlight?: [number, number];
  className?: string;
}) {
  const [shown, setShown] = useState(value);
  const raf = useRef<number>(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const span = reduce ? 0 : duration; // reduced motion: resolve on the first frame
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

  if (!highlight) return <span className={className}>{shown}</span>;
  const [a, b] = highlight;
  return (
    <span className={className}>
      {shown.slice(0, a)}
      <mark className="bg-flare-dim text-flare">{shown.slice(a, b)}</mark>
      {shown.slice(b)}
    </span>
  );
}
