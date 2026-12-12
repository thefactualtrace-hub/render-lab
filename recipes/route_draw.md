# Recipe: route_draw
A line draws itself from A to B along the shortest path over the globe, with a pin at each end.
Use for: a transfer, a journey, a flight, money moving between two places.

Layers: `pin` (start), `route`, `pin` (end).
Camera: start close on A, finish with `"fit": ["pins", "routes"]` so both ends and the whole arc are in frame.

```json
{ "kind": "route", "from": [31.02, -29.86], "to": [-0.12, 51.5], "start": 1.0, "end": 3.6 }
```
Optional: `"arc": "straight"` (flat line instead of great circle), `"color"`, `"width"`.
Rules: longitude comes first. Give every route a pin or label at both ends so the viewer knows what moved. Routes crossing the Pacific are split at the edge of the map on purpose.
