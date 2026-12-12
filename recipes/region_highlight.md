# Recipe: region_highlight
Countries light up one after another while the rest of the map dims.
Use for: tournament hosts, which countries are affected, a league's nations, sanctions or bans.

```json
{ "kind": "region", "names": ["Canada"], "start": 1.0, "color": "#5fd0c5" }
```
Names follow the Natural Earth dataset. Common short names work (USA, UK, DR Congo, Ivory Coast, Czech Republic). If a name is not found, the checker prints the spellings to try.
Known limit: England, Scotland and Wales are not separate yet; the UK is one shape until sub-national detail packs are added.
Use one `region` layer per colour so each one animates in on its own cue.
