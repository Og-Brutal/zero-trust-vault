/**
 * File-type icon: a paper sheet with a folded corner, a coloured label with the
 * extension, and a small glyph for the kind of content. Colours follow the
 * conventions people already recognise (PDF red, Word blue, Excel green,
 * PowerPoint orange) without copying any product logo.
 */

type Kind = "pdf" | "doc" | "sheet" | "slides" | "image" | "archive" | "text" | "data" | "other";

const KINDS: Record<Kind, { color: string; tint: string }> = {
  pdf: { color: "#c9302c", tint: "#fbeceb" },
  doc: { color: "#2b5797", tint: "#e9eff8" },
  sheet: { color: "#1e7145", tint: "#e7f3ec" },
  slides: { color: "#c55a11", tint: "#fbefe6" },
  image: { color: "#7b4fa0", tint: "#f2ecf7" },
  archive: { color: "#a07514", tint: "#f8f1e1" },
  text: { color: "#5b6270", tint: "#eef0f3" },
  data: { color: "#0f766e", tint: "#e4f3f1" },
  other: { color: "#6b6e75", tint: "#efefef" },
};

const BY_EXT: Record<string, Kind> = {
  pdf: "pdf",
  doc: "doc",
  docx: "doc",
  xls: "sheet",
  xlsx: "sheet",
  csv: "sheet",
  ppt: "slides",
  pptx: "slides",
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  zip: "archive",
  txt: "text",
  md: "text",
  json: "data",
};

export function kindOf(filename: string): Kind {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return BY_EXT[ext] ?? "other";
}

/** The file type's colour and light tint, for surfaces that should match the icon. */
export function kindColors(filename: string) {
  return KINDS[kindOf(filename)];
}

function Glyph({ kind, color }: { kind: Kind; color: string }) {
  const s = { stroke: color, strokeWidth: 1.6, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (kind) {
    case "pdf":
      // acrobat-like loop, drawn as a simple curl
      return <path d="M12 13c2 4 4 6 7 6M12 13c-1 3-3 6-4 6s0-3 4-4 6 0 7 1" {...s} />;
    case "doc":
      return (
        <>
          <path d="M9 13h12M9 16h12M9 19h8" {...s} />
        </>
      );
    case "sheet":
      return (
        <>
          <rect x="9" y="12" width="12" height="9" rx="1" {...s} />
          <path d="M9 15h12M9 18h12M13 12v9" {...s} />
        </>
      );
    case "slides":
      return (
        <>
          <rect x="9" y="12" width="12" height="8" rx="1" {...s} />
          <path d="M12 18l2-2 2 1 3-3" {...s} />
        </>
      );
    case "image":
      return (
        <>
          <rect x="9" y="12" width="12" height="9" rx="1" {...s} />
          <circle cx="12.5" cy="14.8" r="1" fill={color} />
          <path d="M10 20l3.5-3 2.5 2 2-1.5 2.5 2.5" {...s} />
        </>
      );
    case "archive":
      return <path d="M15 11v1.5M15 14v1.5M15 17v1.5M13.5 19.5h3v2h-3z" {...s} />;
    case "data":
      return <path d="M12 12c-1.5 0-1.5 1-1.5 2.5S9.5 16 9 16.5c.5.5 1.5.5 1.5 2s0 2.5 1.5 2.5M18 12c1.5 0 1.5 1 1.5 2.5s1 1.5 1.5 2c-.5.5-1.5.5-1.5 2s0 2.5-1.5 2.5" {...s} />;
    case "text":
    default:
      return <path d="M10 13h10M10 16h10M10 19h6" {...s} />;
  }
}

export function FileIcon({ filename, size = 40 }: { filename: string; size?: number }) {
  const kind = kindOf(filename);
  const { color, tint } = KINDS[kind];
  const ext = (filename.split(".").pop() ?? "").toUpperCase().slice(0, 4) || "FILE";

  return (
    <svg width={size} height={size} viewBox="0 0 30 34" aria-hidden className="shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.08)]">
      {/* sheet with folded corner */}
      <path d="M4 2.5h15l7 7V31a1.5 1.5 0 0 1-1.5 1.5h-20A1.5 1.5 0 0 1 3 31V4A1.5 1.5 0 0 1 4.5 2.5z" fill={tint} stroke={color} strokeOpacity="0.35" />
      <path d="M19 2.5v5.5A1.5 1.5 0 0 0 20.5 9.5H26" fill="#fff" fillOpacity="0.7" stroke={color} strokeOpacity="0.35" />
      <Glyph kind={kind} color={color} />
      {/* extension label */}
      <rect x="0.5" y="22.5" width={ext.length > 3 ? 21 : 18} height="8" rx="1.5" fill={color} />
      <text x={ext.length > 3 ? 11 : 9.5} y="28.6" textAnchor="middle" fontSize="5.6" fontWeight="700" fill="#fff" fontFamily="var(--font-geist-sans)" letterSpacing="0.2">
        {ext}
      </text>
    </svg>
  );
}
