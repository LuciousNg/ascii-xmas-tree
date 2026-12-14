# ASCII Xmas Tree: logo guide

## 1. The logo

**Idea.** Centred lines of text make up the tree. The gaps between words step down diagonally, like a string of lights wrapped around it, and an asterisk is the star. It is drawn from the same thing the app is: rows of characters.

**Versions** (all in `logo/`)

| Version | File | Use it for |
|---|---|---|
| Symbol | `axt-symbol.svg` | Avatars, stickers, and anywhere square from 33 px up |
| Small symbol | `axt-symbol-small.svg` | 32 px and below: favicons, tab icons, tiny UI |
| Horizontal lockup | `axt-horizontal.svg` | README header, intro screen, website header (the primary logo) |
| Stacked lockup | `axt-stacked.svg` | Square formats, posters, social images |
| Wordmark | `axt-wordmark.svg` | Footers and credits where the symbol already appears nearby |

Every version also comes as `-reversed` (moonlight and gold on dark backgrounds), `-black`, and `-white` (one colour). PNG copies are in `png/`.

## 2. Clear space

Keep a clear zone around the logo at least **one tree-line height** on every side. That is the height of one of the symbol's horizontal dashes. The zone scales with the logo.

## 3. Minimum size

| Version | Screen | Print |
|---|---|---|
| Horizontal lockup | 200 px wide | 45 mm wide |
| Stacked lockup | 140 px wide | 32 mm wide |
| Wordmark | 180 px wide | 40 mm wide |
| Symbol | 33 px (smaller: use the small symbol) | 8 mm |
| Small symbol | 16 px | 4 mm |

The letters are built from dashes. Below these sizes the dashes drop under about 2 px and the name stops reading, so use the symbol alone instead.

## 4. Colour

The colours come from the app's own tokens (`src/tokens.css`): the night sky, moonlight and the star's gold.

| Name | HEX | RGB | CMYK (approx.) | Role |
|---|---|---|---|---|
| Night | `#0C0F16` | 12 15 22 | 45 32 0 91 | Tree on light backgrounds; dark background |
| Moonlight | `#F5EFD8` | 245 239 216 | 0 2 12 4 | Tree on dark backgrounds |
| Star gold | `#EBC75E` | 235 199 94 | 0 15 60 8 | Star on dark backgrounds |
| Deep gold | `#AF7C00` | 175 124 0 | 0 29 100 31 | Star on light backgrounds (3.7:1 on white) |

The CMYK values are straight conversions. Ask the printer to match them to a Pantone, or proof them before a print run.

**Approved logo and background pairs:**
- Full colour (night and deep gold) on white or light backgrounds.
- Reversed (moonlight and star gold) on Night or other dark backgrounds. This is the home version, matching the app.
- Black or white one-colour for single-colour printing, embroidery and engraving.

## 5. Typography

The wordmark is drawn, not typed. It uses a five-row monospace "scanline" alphabet made of the same dashes as the tree, so there is no font licence to worry about. Never retype the name in a font to stand in for it.

For text set beside the logo, use the app's own families:
- Display: Boska
- Body: Geist
- Code: JetBrains Mono

## 6. Don'ts

- Don't stretch, squash or rotate the logo.
- Don't change the order of the dashes or close the gaps. The gaps are the light string.
- Don't recolour outside the palette, and don't make the star the same colour as the tree in a two-colour version.
- Don't add glow, shadow, gradients or outlines. The app supplies the glow, not the logo.
- Don't resize the parts of a lockup separately.
- Don't use the full symbol below 33 px. Use the small symbol instead.

## 7. Web icons (`web/`)

| File | Use |
|---|---|
| `favicon.svg` | Modern browsers. It switches colours with the browser's light/dark theme. |
| `favicon.ico` (16/32/48 px) | Older browsers. Small symbol on a night tile. |
| `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` | Home-screen and app icons. Moonlight tree and gold star on a night tile. |
| `maskable-512.png` | Android adaptive icon (full bleed, mark kept inside the safe zone) |
| `site.webmanifest`, `head-snippet.html` | Copy the icons into `public/` and paste the snippet into `<head>` |

## 8. Notes

- The masters are hand-built geometry. The generator script is not in the repo; edit the SVGs directly or ask for a regeneration.
- `board/presentation.html` shows the logo in use. The URL and social handle in those mockups are placeholders.
- No trademark search has been done. Run one before any public launch.
