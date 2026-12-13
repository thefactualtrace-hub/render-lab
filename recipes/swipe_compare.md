# Recipe: swipe_compare
A vertical line wipes left to right and reveals the "after" state over the "before" state, on the same map and camera.
Use for: border changes, hosts then and now, ownership before and after, a league's countries in two seasons.

```json
"swipe": { "start": 1.0, "end": 3.4, "labels": ["2018", "2026"] },
"layers": [
  { "kind": "region", "state": "before", "names": ["Russia"], "start": 0.0 },
  { "kind": "region", "state": "after", "names": ["Canada"], "start": 0.0 }
]
```
- Every layer can carry `"state": "before"` or `"state": "after"`. A layer with no state shows in both.
- Give the labels short text (years, "Before", "After"). They sit in the top corners.
- Use a still camera. Both states share one camera, so a moving camera works but makes the comparison harder to read.
- Swipe scenes draw the map twice, so they render about 2x slower. Not a problem on the cloud runner.
