# Interest artwork and glyph sources

All seven assets are standalone SVGs with a 100 × 100 viewBox. They inherit `currentColor`; secondary colors use `.icon-gold`, `.language-wen`, and `.language-enye`.

Music, dance, crafting, travel and photography are custom drawings. The dancer uses one continuous curved body, two extended arms, a lifted leg and a circular head, with no torso construction lines.

## Four fixed characters

| Character | Current outline source | Version | Style | License |
| --- | --- | --- | --- | --- |
| 楷 | cwTeX Q KaiZH Medium | Official TTF blob `56bd32a1…` | Regular-script brush outlines | SIL OFL 1.1 |
| 文 | cwTeX Q KaiZH Medium | Official TTF blob `56bd32a1…` | Regular-script brush outlines | SIL OFL 1.1 |
| A | Libre Baskerville | 2.005 / Google Fonts v24 | Regular serif | SIL OFL 1.1 |
| ñ | Libre Baskerville | 2.005 / Google Fonts v24 | Italic serif, original tilde | SIL OFL 1.1 |

The Chinese glyphs replace the earlier Ma Shan Zheng outlines. Actual enlarged shapes from Ma Shan Zheng, LXGW WenKai TC and cwTeX Q KaiZH were compared against the user-supplied screenshot. cwTeX was selected for its more controlled stroke width, open proportions and regular-script structure. It is the closest of the inspected candidates; the original screenshot font is not conclusively identified and an exact font match is not claimed. The Latin characters replace hand-drawn line geometry. Libre Baskerville is an explicitly selected open-source serif alternative to Georgia, not a runtime fallback. The page heading directly reuses the homepage `.section-kicker` paragraph style, with heading semantics supplied by `role="heading" aria-level="1"`. No independent heading CSS remains.

Original sources and full licenses:

- [cwTeX Q Chinese fonts](https://github.com/l10n-tw/cwtex-q-fonts), [official TTF](https://github.com/l10n-tw/cwtex-q-fonts-TTFs/blob/master/ttf/cwTeXQKaiZH-Medium.ttf), [local license](cwTeX-OFL.txt). Copyright 1999–2014 Tsong-Min Wu, Tsong-Huey Wu, Edward G.J. Lee and Chen-Pan Liao, with the precise dates and reserved names retained in the license. Only two Chinese glyphs are extracted from the Chinese-only OFL edition.
- [Libre Baskerville](https://github.com/impallari/Libre-Baskerville), [Google Fonts distribution](https://github.com/google/fonts/tree/main/ofl/librebaskerville), [local license](LibreBaskerville-OFL.txt). Copyright 2012 The Libre Baskerville Project Authors; reserved font name Libre Baskerville.

Both licenses permit use, modification, embedding, and redistribution subject to their conditions. Complete licenses and copyright notices accompany these extracted outlines. The SVG filenames do not create a font family under a reserved name.

The Latin pair was obtained through the Google Fonts text-subset service. The Chinese glyph data was read from the official cwTeX Chinese-only OFL TTF blob. Downloaded material remains temporary. Glyph contours were decoded into quadratic SVG paths, including composite components, scaled into the asset viewBox and vertically flipped. No strokes were manually substituted into the original glyph outlines. The ñ includes the source font's tilde.

**Nothing was installed locally. No TTF/WOFF/WOFF2 font is embedded in the repository. No external font is loaded by the page.** The final SVG paths work independently of fonts on the viewer's computer, with no silent fallback. Source URLs, versions, subset hashes, and license blob hashes are recorded in [glyph-sources.json](glyph-sources.json).

`OFL.txt` and `MaShanZheng-OFL.txt` retain the licenses of earlier alternatives as provenance. Their glyph outlines are no longer used by this page. A and ñ and their existing SVG coordinates were left unchanged in this refinement. Comparison renders are saved locally in `output/interests-targeted/glyph-comparison.png`.

## Phase 4C travel greetings

`travel-greetings.svg` adds fixed outlines for 你好 from the same cwTeX Q KaiZH Medium source (glyph IDs 219 and 1816; source font blob `56bd32a1b59398c5604010c5794564a54a731fcb`). The existing `cwTeX-OFL.txt` applies. No font file is added or loaded at runtime. Hello and Hola reuse the website's existing Georgia / Times New Roman serif stack in the new map composition. Original seven interest assets and glyphs remain unchanged.
