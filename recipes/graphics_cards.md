# Graphic scenes: data and evidence cards
A graphic scene has `"type": "graphic"` and a list of `blocks`. Each block sits in a `box` of the page, written as [x, y, width, height] fractions from 0 to 1 (default: the whole page). Add `title` and `subtitle` for a headline. `source_line` is required.
Several blocks can share a page, for example a counter on the left and bars on the right. Give each its own `start` time.

## counter
A big number counts up. `{ "kind": "counter", "to": 12400000, "prefix": "£", "label": "Total paid", "sub": "Over five seasons", "start": 0.4 }`
Options: `from`, `suffix`, `decimals`, `thousands` (separator, default ","), `duration`.

## bars
Horizontal bars grow in turn. `{ "kind": "bars", "prefix": "£", "suffix": "m", "decimals": 1, "highlight": "2022/23", "items": [ {"label": "2021/22", "value": 2.6}, ... ] }`
Options: `max` (to keep a shared scale across scenes), `stagger`, per-item `color`. Up to 10 bars.

## line
A line draws across a grid. `{ "kind": "line", "ymin": 40, "prefix": "£", "suffix": "m", "x_ticks": [2018, 2019, 2020], "series": [ {"label": "Income", "points": [[2018, 62], [2019, 66]], "annotations": [ {"x": 2019, "text": "Season halted"} ]} ] }`
- By default the vertical axis starts at zero. If you set `ymin` above zero (or `"y_zero": false`) the chart draws an axis-break mark and a note "Vertical axis starts at ..., not zero". This is automatic and cannot be switched off.
- Annotations appear when the line reaches their `x`.

## timeline
Events appear along a rail, alternating above and below. `{ "kind": "timeline", "events": [ {"date": "March 2019", "title": "Entity A buys a stake", "note": "Filed with the registry"} ] }`
Evenly spaced, not to scale. 2 to 7 events; more than 7 gets a warning (split it).

## document
A paper page with monospace text. You write the lines already broken the way you want them.
`{ "kind": "document", "title": "Services agreement (extract)", "lines": ["..."], "highlights": [ {"line": 2, "text": "EUR 250,000", "start": 1.8} ], "redact": [ {"line": 4, "text": "Beneficial Owner", "start": 3.0} ], "stamp": {"text": "Extract", "start": 4.0, "at": [0.78, 0.86]}, "page_note": "Page 2 of 9" }`
- `text` must appear exactly in the line you name; the checker tells you if it does not.
- IMPORTANT: everything in the block is stored in the scene file. On a public repository only use text already published, or codenames. A redaction bar hides text on screen, not in the file.
- Show only what the source says. Quote exactly; never paraphrase inside a document block.

## entities
One to four cards for people, companies or clubs. `{ "kind": "entities", "cards": [ {"name": "Entity A", "role": "Holding company", "status": "Named in the filing", "note": "Registered in Malta", "color": "#5fd0c5"} ] }`
`status` is required and is shown on the card. Say exactly what the source establishes ("Named in the filing", "Denies wrongdoing", "Club owner"). A card must never imply more than the source says.

## tree
An ownership or structure chart that builds down from the top. `{ "kind": "tree", "nodes": [ {"id": "a", "label": "Entity A", "sub": "Holding company"} ], "edges": [ {"from": "a", "to": "c", "pct": "60%"} ] }`
Layout is automatic. Edges point from owner to owned. Loops are rejected. Percentages are text you supply from the filing.

## sankey
Money (or anything countable) flows left to right through companies. Ribbon width is the amount.
`{ "kind": "sankey", "prefix": "£", "suffix": "m", "decimals": 1, "nodes": [ {"id": "c", "label": "Club C"}, {"id": "a", "label": "Entity A"} ], "links": [ {"from": "c", "to": "a", "value": 6.0, "label": "optional text"} ] }`
- Layout is automatic: columns follow the flow, and nodes are ordered to reduce crossings. Money can only flow forward; loops are rejected.
- A node that receives more than it passes on (or the reverse) gets a grey fading "Not traced" stub for the difference, and the checker warns you. This is deliberate: gaps in the trail show on screen instead of being hidden. If your source really does show the full amount, fix the numbers; if it does not, leave the stub.
- Each link shows its amount when the ribbon is wide enough, or always if you give it a `label`. Use up to about 12 nodes and 5 columns; split bigger flows into two scenes.
- Pass `"column": 2` on a node to force its column. Per-node or per-link `color` is optional.

## Evidence rules for every card
- Numbers and dates come from you; the engine never invents or formats beyond what you set.
- Use codenames in the public repository until a name is published. Add real names in your editor.
- Put the source in `source_line`.
