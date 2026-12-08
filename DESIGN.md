# Design: "Carta marmorizzata" (marbled paper)

Chosen by the owner on 2026-12-08 from two directions (the other was "Damasco", damask silk).

## Idea

Marbled paper travelled from the East into Italy, where it became the classic endpaper of Florentine bookbinding. The learner makes the reverse journey, from Italian to Syrian Arabic. The app is a well-bound notebook: a marbled cover with a paper label, and paper swatches for the units.

## Signature move

Each unit on the path is a paper swatch:

- **Locked**: plain paper with a dashed outline and a lock.
- **In progress**: straight combed stripes (the marbling has been laid on the bath but not yet swirled).
- **Finished**: fully marbled.

The lesson progress bar fills with marbling, and finishing a unit reveals its marbled swatch.

## Palette (css/tokens.css)

| Role | Token | Hex |
|---|---|---|
| Ground (blush paper) | `--paper` | #F7E9EA |
| Text | `--ink` | #2B1E3F |
| Secondary text | `--ink-soft` | #6A5480 (5.6:1) |
| Shell, primary buttons | `--indigo` | #2E2A5C |
| Marbling accents | `--rose`, `--saffron`, `--blush` | #D9467A, #E0A43A, #F2C6CF |
| Rose used as text | `--rose-ink` | #B12F60 (5.2:1) |
| Correct / wrong | `--ok`, `--bad` with tints | only for answer feedback |

## Type

- **Bodoni Moda** for headings: Bodoni was a Parma typographer, an Italian voice.
- **Figtree** for the interface: friendly, very legible at small sizes.
- **Amiri** for Arabic: a classic Naskh with clear diacritics, always set larger than the Latin around it.
- Transliteration is in the Syrian chat alphabet (mar7aba, 2ahwe), italic in `--ink-soft`, and can be hidden from the profile page.

## Rules

- Interface language is Italian. Arabic is always wrapped with `lang="ar" dir="rtl"`.
- Touch targets at least 44 px, visible focus ring in rose, reduced motion respected.
- Icons are one inline stroke set (index.html), never emoji.
- No gradients on text, no side-stripe cards, no eyebrow labels over headings.
