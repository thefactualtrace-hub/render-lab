# Detail packs: borders inside countries
By default a map only knows country borders. Add `"detail": ["ZAF", "GBR"]` to a scene to load country detail packs from the `packs/` folder.

What a pack adds
- thin borders inside the country (provinces, states or regions), fading in as the camera zooms past about 2.6
- names you can highlight with a `region` layer: `"KwaZulu-Natal"`, `"Gauteng"`, `"England"`, `"Scotland"`, `"Wales"`, `"Northern Ireland"`
- a deeper zoom limit (7.5 instead of 5.6)

```json
"detail": ["ZAF"],
"layers": [ { "kind": "region", "names": ["KwaZulu-Natal"], "start": 2.0 } ]
```
Rules
- Codes are 3-letter ISO codes (ZAF South Africa, GBR United Kingdom, ESP Spain, USA, BRA ...). The checker lists the packs you have.
- The UK pack holds England, Scotland, Wales and Northern Ireland (Natural Earth "map units"). Other countries hold their first-level regions (provinces, states, regions).
- If a region name matches a country (for example Georgia), write it as `"USA:Georgia"` to pick the region.
- Coastlines still come from the world base map, so at zoom 7 and deeper the coast can sit a little off the pack's outlines.

Starter packs: ZAF GBR ESP ITA DEU FRA NLD PRT BEL BRA ARG URY COL USA MEX CAN NGA GHA SEN CIV EGY MAR DZA TUN CMR ZWE ZMB KEN TZA AUS JPN KOR SAU.
Need another country? Ask Claude in the chat: it builds the pack from Natural Earth (public domain) with `tools/make-pack.mjs` and gives you one small file to upload into `packs/`.
