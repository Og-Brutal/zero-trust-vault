# Zero-Trust Vault: Frontend Design System

Read this before building any page. The product should feel like a premium, next-generation
cybersecurity tool, not a SaaS template.

## Principles
1. **Dark-first, but lit.** Layered ink surfaces, a fixed `.atmosphere` (two soft light sources
   plus a faint grid), hairline borders and a lit top edge on panels. Never plain black with white text.
2. **Type carries the identity.** Huge, tight display headlines (`.display`, Bricolage Grotesque),
   mono for data and labels (`.eyebrow`, Geist Mono), and Geist Sans for body text.
3. **Asymmetry over grids.** Offset columns, right-aligned section heads, full-bleed bands,
   vertical labels. Avoid rows of identical rounded cards.
4. **Color means something.** Accents are semantic, never decorative:
   | Token | Meaning |
   |---|---|
   | `signal` (lime) | sealed, verified, allowed, primary action |
   | `ion` (violet) | keys, identity, users, permissions |
   | `flare` (red) | tampered, denied, destructive |
   | `amber` | warning, expiring, revoked, nonce |
5. **Motion has a job.** It shows data changing (`ScrambleHex`), a path being followed (`.flow`),
   state (`.pulse` = live) or arrival (`<Reveal>`). Nothing loops for decoration. Everything
   respects `prefers-reduced-motion`.
6. **No icon soup.** Use typographic glyphs (`→ ● ✕ ↓`) and the brand `Mark`. Add an icon only when
   text can't do the job.
7. **Security is shown, not claimed.** Wherever possible, visualize the real mechanism: hashes, keys,
   permissions and audit entries.
8. **The UI is never the security boundary.** Hide controls the user can't use for UX reasons, but the
   server must enforce every rule. No secrets in client code.

## Tokens (`src/app/globals.css`)
- Surfaces: `ink-0` (floor) → `ink-1` (sunken) → `ink-2` (panel) → `ink-3` (raised) → `ink-4` (hover)
- Lines: `line`, `line-strong`. Text: `fg`, `fg-muted`, `fg-faint`
- Radius: `var(--radius)` = 3px. Keep corners nearly sharp.
- Easing: `var(--ease-out)`

## Building blocks
| Class / component | Use |
|---|---|
| `.panel` | Flat surface with hairline border and lit top edge |
| `.btn .btn-primary` / `.btn-ghost` | Mono uppercase buttons; the primary button glows on hover |
| `.eyebrow` | Small mono kicker labels (`01 / Section`) |
| `.display` | Headlines |
| `<Reveal>` | One-time fade-up on scroll |
| `<Rail>` | Vertical numbered navigation (desktop) / top bar (mobile) that tracks the active section |
| `<SystemStatus>` | Live API telemetry dot and latency |
| `<ScrambleHex>` | Animates new hex (ciphertext, hashes) resolving into place |
| `viz/CipherConsole` | Live AES-256-GCM seal and tamper demo (WebCrypto) |
| `viz/KeyEnvelope` | KEK → DEK → blob hierarchy diagram |
| `viz/HashLedger` | Hash-chained audit entries with tamper detection |
| `viz/AccessMatrix` | Role × action matrix with the matching server check |

## Page personalities (planned)
- **Landing**: manifesto, live demos, asymmetric sections
- **Auth**: split screen; one side quiet form, the other a live readout of what happens to the password (Argon2id)
- **Vault (documents)**: dense list or index layout, not a card grid; each row shows its seal and integrity state, and uploading animates through the encrypt → seal → stored steps
- **Document detail**: permission graph (who can do what), integrity verification, sharing drawer
- **Audit (admin)**: the ledger as a timeline with chain-verification status and suspicious-activity highlights

## Accessibility checklist
Visible `:focus-visible` rings, `aria-live` on status changes, `sr-only` text for symbol-only
states, sufficient contrast for `fg-muted` on `ink-*`, responsive down to 375px, keyboard-reachable
interactive diagrams.
