# House looks
A look is a theme: colours, title typography, grain and vignette. Pick it in a scene with `"theme": "ledger"`, `"paper"` or `"floodlight"` (older names `night`, `pitch`, `chalk` still work).
Every look has ONE hero colour (`accent`), one secondary (`accent2`) and one neutral-ish (`accent3`). In any scene you can write `"color": "accent2"` instead of a hex code, so the same scene changes with the look.

| Look | Base | Hero | Titles | Feels |
|---|---|---|---|---|
| ledger | slate-navy | amber | italic serif | muted documentary, matches the chapter-change cards |
| paper | warm off-white | oxblood red | italic serif | printed investigation, daylight |
| floodlight | deep green-black | lime | bold caps sans | match-night, energetic |

Preview any scene in a look without rendering video: `node engine/render.mjs --scene NAME --preview --theme paper` writes `out/preview/NAME.paper.png`.
