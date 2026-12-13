# Recipe: flow_arcs
Several curved lines flow from different origins into one place (or out of one place). Line thickness shows size.
Use for: transfers into a league, money from many sources, supporters travelling, exports.

```json
{ "kind": "flow", "start": 0.8, "stagger": 0.5, "duration": 1.3,
  "flows": [ { "from": [3.38, 6.52], "to": [-0.12, 51.5], "value": 5, "label": "5" } ] }
```
- `value` sets thickness (relative to the largest value in the layer). `label` is shown on the arc once it has finished drawing. Write labels exactly as you want them on screen, with units, because the engine does not format numbers.
- Arcs are curved on screen, not great circles. Keep flows that cross the left or right edge of the world map out of one scene (the Pacific edge is not wrapped).
- Add a `pin` layer for the shared end so the viewer knows where everything goes.
- Camera: `"fit": ["flows"]`, with `"pad": 0.3` so arcs and labels stay inside the frame.
- Mark made-up values clearly: use a caption and the source line.
