# Place lookups: cities and stadiums by name
Anywhere a scene wants a position (`at`, `from`, `to`, `center`, or an item in a camera `fit` list) you can write a name instead of `[longitude, latitude]`.

```json
{ "kind": "pin", "at": "city:Durban", "label": true, "start": 0.3 }
{ "kind": "pin", "at": "stadium:Anfield", "label": "Anfield", "start": 1.0 }
{ "kind": "route", "from": "city:Durban", "to": "city:Madrid", "start": 1.0, "end": 3.2 }
"camera": [ { "t": 2.0, "fit": ["city:Durban", "stadium:Santiago Bernabéu"] } ]
```
- `"label": true` shows the place's own name.
- Cities come from Natural Earth's populated places (public domain, about 7,300 cities and towns). Accents and capitals do not matter ("Sao Paulo" works).
- If a name matches several places, add the country: `city:Birmingham,USA` (3-letter or 2-letter code). Without it the most populous is used and the checker warns you which others exist.
- Stadiums come from `data/stadiums.json` (see `data/STADIUMS.md` for the list). Club names are not looked up, only stadium names and common aliases ("Soccer City" works for FNB Stadium).

## How far to trust a stadium position
- **verified**: confirmed against a published source (the source is recorded in the file). Safe at any zoom.
- **cross-checked**: sits in its city and agrees with an independent list to within about 1.5 km. Fine for wide views.
- **approximate**: sits in its city, but from a single source. About 1 to 3 km. Fine for city or country views; confirm before a close-up.
The checker prints a warning whenever a scene uses an unverified stadium.

## Adding or verifying
Ask Claude: "add Stadium X" or "verify these stadiums". Claude looks up a published source, adds the entry, records the source, and gives you one updated `data/stadiums.json` to upload. Never paste coordinates from memory into a scene for something you will show up close.
