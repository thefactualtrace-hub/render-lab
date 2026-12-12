# Recipe: locator_zoom
The camera glides from a wide view down to one place, then a pin and label land on it.
Use for: "this happened here", a stadium, a head office, a town.

Camera keyframes only need `t`, `center` and `zoom` (0 = whole world, +1 = twice as close). The camera takes a smooth zoom-and-pan path between keyframes, so a long move pulls out a little and then in, which keeps the viewer oriented.
Start the pin after the camera arrives (`start` about 0.2 s before the last keyframe).

Known limit: borders inside countries are not drawn yet. Stay at zoom 5.6 or below until country detail packs exist; the checker warns you.
Check pin coordinates against a source before publishing. Example scenes use approximate positions.
