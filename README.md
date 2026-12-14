# render-lab

Free cloud rendering for map shots. You upload small scene files, GitHub renders the clips, you download them.
Your PC only needs a web browser, 7-Zip and your video editor.

> This repository is PUBLIC. Everything in it, including the commit history, is visible to everyone.
> See "What never goes in this repository" below.

## One-time setup (about 30 minutes)

1. Create a free account at github.com.
2. Create a new repository named `render-lab` and set it to **Public**. Tick "Add a README" so the page is not empty.
3. Unzip `render-lab.zip` on your PC.
4. In the repository click **Add file > Upload files**. Drag in everything from the unzipped folder EXCEPT the hidden `.github` folder: `data`, `engine`, `packs`, `recipes`, `scenes`, `tools`, `package.json`, `package-lock.json`, `README.md`, `.gitignore`. Click **Commit changes**.
5. Add the workflow by hand (browsers often skip hidden folders when dragging):
   - **Add file > Create new file**.
   - In the name box type exactly: `.github/workflows/render.yml` (typing the slashes creates the folders).
   - Open `render.yml.txt` from the unzipped folder, copy everything, paste it into the big box.
   - Click **Commit changes**.
6. Add your password: **Settings > Secrets and variables > Actions > New repository secret**. Name: `ZIP_PASSWORD`. Value: a long random password. Save it in your password manager. You need it to open every download.
7. Open the **Actions** tab. If GitHub asks, click the button to enable workflows.
8. Test it: Actions > **render** (left list) > **Run workflow** > leave `all` and `draft` > **Run workflow**. Wait for the green tick (a few minutes).

If step 8 fails, open the run, click the red step, copy the red text and paste it into the chat.

## House looks
`"theme": "ledger" | "paper" | "floodlight"`. See `recipes/house_looks.md`.

## Updating to a newer zip
Always upload EVERYTHING from the new zip, not only the folders you think changed: `data`, `engine`, `packs`, `recipes`, `scenes`, `tools`, `package.json`, `package-lock.json`, `README.md` and `.gitignore`. Files with the same names replace the old ones. The two `package` files matter most: if they are old, the run fails with "SETUP PROBLEM: package.json is version ... but the engine is version ...". The `.github` folder only changes when Claude says the workflow itself changed.

## Every chapter

1. Claude gives you scene files (`something.json`). Upload them: **Add file > Upload files**, drop them in the `scenes` folder, **Commit**. Uploading to `scenes/` starts a draft render automatically.
2. **Actions** tab > click the newest run > wait for the green tick.
3. Scroll to **Artifacts** at the bottom, click **clips**. GitHub downloads a `.zip`.
4. Open that `.zip` (Windows opens it normally). Inside is `clips.7z`.
5. Open `clips.7z` with 7-Zip (free, 7-zip.org), type your `ZIP_PASSWORD`.
6. You get one `.mp4` per scene, plus a `stills` folder with preview pictures.
7. Approved the draft? Actions > **render** > **Run workflow**. Type the scene id (the file name without `.json`) and change quality to `final`. Run it and download as above.

Clips are silent picture clips. Add your voiceover and music in your editor.

## Place names instead of coordinates
Write `"city:Durban"` or `"stadium:Anfield"` wherever a position is needed. `data/STADIUMS.md` lists the stadiums and how far each position can be trusted. See `recipes/place_lookups.md`.

## Adding a country detail pack
Packs live in `packs/` (one small `.json` per country). To add one, ask Claude for the country; upload the new file into the `packs` folder like a scene. See `recipes/detail_packs.md`.

## Writing a scene
Two kinds of scene: `"type": "map"` and `"type": "graphic"`.

See `recipes/` for the six recipes: `route_draw`, `locator_zoom`, `region_highlight`, `flow_arcs`, `network`, `swipe_compare` (plus `detail_packs` and `place_lookups`). For numbers, documents, timelines and ownership charts see `recipes/graphics_cards.md`, and `scenes/` for working examples.
Rules the checker enforces: every scene needs an `id` and a visible `source_line`; coordinates are `[longitude, latitude]` (longitude first); country names must exist in the dataset.

## What never goes in this repository

- narration or script text, claims, legal notes
- names of people or companies not yet named in a published video (use codenames such as "Entity A" in labels, and add real labels in your editor)
- unreleased titles, thumbnails, or any audio
- anything that, read alone, would reveal an unpublished story

Safe: engine files, recipes, and scene files with only places, timing and neutral labels.
If something leaks, delete the repository and treat what was in it as public.

## Troubleshooting

- "ZIP_PASSWORD secret is not set": step 6 of setup.
- "country ... not found": use the spelling the checker suggests.
- "label could not be placed": move the pin label with `"prefer": "left"` or choose a closer or wider camera.
- Run is red but you changed nothing: open the red step and send the text to Claude.
- Rendering is only allowed for your own project content; read GitHub's Actions terms once.
