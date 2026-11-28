# Zero-Trust Vault: Frontend Design Notes

Theme: **"Archive"**. Warm paper, ink text, one deep green accent and serif headings. It should feel
attractive, interactive and professional, like a carefully made product, and never like a generated
template. Read this before building a new page.

## Principles
1. **Own identity, not the AI default.** Light paper background instead of dark neon. Serif display type
   (Fraunces) with Geist Sans for body text. One accent color (deep green). No gradient or outline text,
   glows, grid backgrounds or rotated labels.
2. **Plain, descriptive headings and team voice.** For example "How it works", "Audit log", "Who can do
   what". Copy is short and factual in the first person ("We encrypt each file…"), and honest about
   limitations. No slogans.
3. **Tactile interactivity with a purpose.** Every interaction explains a real security mechanism: the
   flip card (plaintext vs. what's on disk), the step explorer, the flip-a-bit GCM demo, the key diagram,
   chain tampering and the role table. Use hover depth, press feedback and short swap animations.
4. **Type rules.** Sentence case everywhere. Use Geist Mono only for hashes, keys, event codes and code.
5. **Layout.** Vary the rhythm: two-column with the sides swapped, a full-width tinted band, framed
   panels, side-by-side heading and intro. Don't stack identical sections.
6. **No fake status UI.** Never add things like an "API online" indicator or polling.
7. **The UI is never the security boundary.** The server enforces every rule, and the client holds no
   secrets.

## Tokens (`src/app/globals.css`)
- Paper surfaces: `ink-0` page `#f4f1ea` · `ink-1` band · `ink-2` panel `#fbfaf6` · `ink-3` selected
- Text: `fg` `#1c1e22` · `fg-muted` · `fg-faint`. Lines: `line`, `line-strong`
- Accent: `accent` `#1f5c47`, `accent-strong`, `accent-dim`. Errors: `danger`, `danger-dim`
- Code and "on disk" surfaces: dark green-black `#1d2522` with text `#d7e2dc`
- Radius 8px, easing `var(--ease)`

## Building blocks
| Class / component | Use |
|---|---|
| `.serif` | Headings (Fraunces) |
| `.panel` | Paper card with a soft shadow |
| `.btn-primary` / `.btn-ghost` | Buttons |
| `.link` | Nav link with an underline that grows on hover |
| `.swap-in` | Short fade-up when a detail view changes |
| `viz/SealCard` | Hero flip card: document vs. real ciphertext |
| `viz/FlowSteps` | Clickable lifecycle: sign in → upload → encrypt → store → share → download → log |
| `viz/CipherConsole` | Live AES-256-GCM encryption and flip-a-bit demo |
| `viz/KeyEnvelope` | Master key → per-file key → encrypted file diagram |
| `viz/HashLedger` | Hash-chained audit table with edit/delete tampering |
| `viz/AccessMatrix` | Role × action table with the backend check |

## Upcoming pages
- **Sign in / register**: a centered paper card with a serif title and a short note on Argon2id
- **My documents**: a table with an upload drop zone, integrity status per row and a share drawer
- **Document page**: details, people with access (with revoke), and a verify-integrity button
- **Admin audit log**: `HashLedger` with real data, filters and the chain-check result

## Accessibility
Visible focus rings, `aria-live` on status text, `sr-only` text for symbols, one `<main>`, works at 375px,
diagrams reachable by keyboard, and `prefers-reduced-motion` respected.
