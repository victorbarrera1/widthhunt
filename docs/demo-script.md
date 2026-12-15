# 20-second demo script

Recording setup: a terminal on the left, Chromium (headed) on the right showing
`examples/site/header.html?variant=broken&lang=es` with the window at 760 px.

| Time | Screen | Narration (one line) |
| --- | --- | --- |
| 0–4 s | Drag the browser edge from 760 px down to 706 px. The «Guardar cambios» button slides out of the header. | "At 706 pixels, in Spanish, the save button is gone." |
| 4–8 s | Change `lang=es` to `lang=en` at the same 706 px. «Save» is back and clickable. | "Same width in English: it works." |
| 8–15 s | Terminal: `widthhunt scan --config examples/header.json --mode exact`. The report lists `BLOCKED 703-710px locale es` with `neighbours: 702px ok, 711px ok` and `same widths in en: ok at all 8 widths`. | "WidthHunt checks every pixel and every language and finds the exact band." |
| 15–20 s | Open the annotated screenshot, then run `--config examples/header-fixed.json`: `Verdict: PASS`. | "It hands you a screenshot and a repro test, and confirms the fix." |

To produce the files shown in the last two rows, run `npm run demo`; output goes to
`widthhunt-out/demo/`.
