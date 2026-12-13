# Recipe: network
Points pop in one by one, then lines connect them. A node marked `hub` is larger and pulses.
Use for: company structures, who is linked to whom across countries, club ownership groups.

```json
{ "kind": "network", "start": 0.8, "stagger": 0.35,
  "nodes": [ { "id": "a", "at": [55.27, 25.2], "label": "Entity A" }, { "id": "b", "at": [14.51, 35.9], "label": "Entity B", "hub": true } ],
  "links": [ { "a": "b", "b": "a" } ] }
```
- Node ids must be unique; every link must use ids that exist (the checker lists them).
- Use codenames in the public repository until the real names are published. Add real labels in your editor.
- Links show a connection, not a flow. Do not use them to claim money moved or control existed unless your sources say so.
- Camera: `"fit": ["nodes"]`. Crowded areas (for example several European cities) get automatic label placement, but very close nodes may need `"prefer": "above"` or a closer zoom.
