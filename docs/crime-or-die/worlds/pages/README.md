# The two pages

`custom.html` and `real.html` are the easy versions of [custom-worlds.md](../custom-worlds.md) and
[real-places.md](../real-places.md). They are on the owner's own artifact server. Change the document first, and then the page.

| File                  | What                                                                             |
| --------------------- | -------------------------------------------------------------------------------- |
| `page.css`, `page.js` | Shared: chapters, bigger letters, reading aloud, full-screen pictures, live maps |
| `custom.js`           | The small drawing board, and the worlds of GTA                                   |
| `real.js`             | The sliders for scale, neighbourhood and climate                                 |
| `img/`                | Pictures from the first page, made smaller                                       |
| `tools/publish.mjs`   | Puts one page with all it needs in a folder, ready to publish                    |
| `tools/build.mjs`     | Bundles the map engine of the branch, with a camera that can look from the side  |
| `tools/live.ts`       | What goes in that bundle                                                         |
| `tools/save-maps.mjs` | The seven real places as sketches                                                |
| `tools/check.mjs`     | Opens every chapter and starts every live map, on a desktop and on a phone       |

The engine (`live.js`, 0.4 MB) and the seven places (`maps/`, 3.5 MB) are not in the repo, because they are made from other
files. Without them a page still opens, and only "Start" on a live map does not work.

## Publish again

```sh
# The engine and the places, in the folder of the first page. Only after a change on the branch.
git worktree add /tmp/cod-maps t3/crime-or-die-custom-map-research && (cd /tmp/cod-maps && npm ci)
node tools/build.mjs /tmp/cod-maps ~/.cache/crime-map/findings
node tools/save-maps.mjs /tmp/cod-maps ~/.cache/crime-map/findings/maps

# Gone from this machine? They are part of the first page too: pa pull hopi6wso

node tools/publish.mjs custom ~/.cache/crime-map/findings /tmp/custom-page
node tools/check.mjs /tmp/custom-page phone
pa publish /tmp/custom-page --id 1fvqi6yo --json
```

For the other page: `real`, and the id `gk6gd3ck`. `save-maps.mjs` reads the map data that the command `real` keeps in
`~/.cache/crime-map/osm`. On another machine, run that command first for the places in its list.
