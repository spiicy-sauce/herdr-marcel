# Marcel

Marcel is a little sheep that lives in your chat panes.

![Marcel](preview.png)

## What you see

- **Grass:** a strip at the bottom of the chat pane of the tab you are viewing, 12 px tall (62 px when Marcel is in that tab), or taller when it sits near the bottom of the window (see Watch out). It spans the pane from the sidebar to the side panel, 6 px in from each side. Up to 10 tufts at random spots. Each tuft has one of 6 blade shapes, a size from 80% to 125% (12 × 9 px at 100%), and 3 stages: full, half, stubs. Grass and Marcel use the theme's `foreground` color.
- **Marcel:** a flat silhouette sheep, 64 × 48 px, facing left or right. He has a cloud-shaped woolly body, a long face, flat ears like a hat brim, a cut-out eye, a second dot eye floating in front of his face, and thin curved legs with round tips.
- **Frames** (whole-sheep sprites, swapped with no fade): `graze-up`, `graze-down`, `graze-chew` (the head tilts down to the grass), `walk-a`/`walk-b`, `leap`/`tuck` (running), and `sleep` (body flat on the ground, no legs, both eyes closed as curved lines).
- **Optional icons:** `icon.svg` (Marcel standing) can mark his tab in a tab bar and his space in a sidebar. See the README.

## How it behaves

- **Grass growth:** logarithmic. A bare field reaches 1 tuft after about 1 minute, about 4 after 5 minutes, about 8 after 30 minutes, and 10 full tufts after 1 hour. Growth depends on how much grass a field has, so an eaten field regrows the same way. A tab's first field starts from the creation time of its oldest terminal.
- **Grazing:** Marcel stands with his muzzle on a tuft and chews for one cycle (1.4 s head up, then 3 × head down/chew at 650 ms). Each cycle eats one stage. When the tuft is gone, he walks to the nearest tuft at 60 px/s, with his legs stepping.
- **Leaving:** when his tab has no grass and another tab has some, he walks slowly off the nearer edge of the pane (50 px/s). Then he moves to another tab, picked by how much grass it has.
- **Click:** he hops 10 px and runs off the nearer edge (0.32 px/ms, ease-in). He moves to another tab and avoids the tab you clicked him in for 15 minutes.
- **Arriving:** if he arrives in the tab you are viewing, he walks in from a random pane edge to the nearest tuft.
- **Naps:** once per clock hour, for 5 to 10 minutes, at a minute derived from the hour. He lies down and does not eat, walk or leave. Clicks do nothing, and the tooltip says "Marcel is asleep".
- **Background:** while you view another tab, his eating, walking and naps are replayed every 3 s at the same pace. When you open his tab, he is wherever the replay put him.
- **Resize:** the field reopens when the window, sidebar, side panel or the space under the chat pane changes size, when the zoom changes, or when the ground is raised or lowered. Tufts are stored as fractions of the pane width, so the same grass fits the new pane.
- **Updates:** every 6 hours (and 20 s after start) the host compares `files.json` with the copy on GitHub. A newer version posts a notification. Clicking it downloads every file listed and writes it into `mods/marcel/`, and Herdr hot-reloads the mod.

## Built from

- **One mod, `mods/marcel/`.** `main.js` picks a role from its props:
  - **start** (no props; opened by `mod.open {name: "marcel"}` or the palette entry "Marcel: let him in") opens the host and closes itself.
  - **host** (`host.js`): a kept window (`key: "marcel-host"`, `keep: true`, 2 × 2 px, bottom-left, no frame) that Herdr reopens on every start and layout show. Every 1 s it reads `window.json` plus the sidebar and panel sizes from `layout()`. It finds tab ages with `hc get <terminal> --json` (`created_ms`), keeps one field window open for the active tab, runs the background replay every 3 s, checks for updates, and handles the mod commands `marcel.update` and `marcel.check`.
  - **measure** (`roles.js`): a transparent window as big as the app window (`width: 1, height: 1` shares). Its `on_size_change` gives the window size. It opens the field window at the chat pane's bottom edge, then closes itself.
  - **field** (`field.js`): the grass, and Marcel when he lives in that tab. Every behavior choice goes through `decide()`: sleep → graze → walk to the next tuft → leave → rest.
- **`sim.js`:** growth, naps, tuft picking, moving between tabs, and `simulate()` (the background replay).
- **`geometry.js`:** the chat pane box. It reads the sidebar and panel widths from the layout's `sidebar` and `panel` nodes, and the space under the chat pane from the visible fixed-size blocks after `main` in each column that holds it, plus the bottom padding of each node that holds it (for example a 28 px status bar plus 8 px `work-body` padding, or an 8 px `work-bottom` row). It assumes 8 px work padding and 8 px gaps, and raises or lowers the ground by `marcel.ground`.
- **`update.js`:** reads `files.json` from `raw.githubusercontent.com/spiicy-sauce/herdr-marcel/main/mods/marcel/` and writes files with `writeTextFile`.
- **Shared state:** `marcel` = `{tab, pos, avoid, leaving}`, `marcel.fields` = grass per tab, `marcel.field` = `{id, key}` of the open field window, `marcel.ground` = px the ground is raised (negative: lowered).
- **Herdr functions:** `openOverlay` (kind `window`, frame `none`), `closeOverlay`, `shared`/`setShared`, `spaces`, `panes`, `layout`, `hc`, `readTextFile`, `writeTextFile`, `fetch`, `notify` (with `action`), `nextCommand`, `theme`, `settings().zoom`, `window()`.
- **Programs run:** `hc get` only.

## Watch out

- Mods cannot import across folders. Everything Marcel needs is in `mods/marcel/`. Icons in other mods only read `shared("marcel").tab`.
- An open window does not restart when its mod's files change. Long-lived windows must notice they are stale: a field closes itself when `marcel.field.id` is not its own id.
- `mod.open` opens a dialog. The start role must close it with `closeOverlay(props().overlay)`, after a short timer, not during `init`.
- A field that opens mid-walk must resume the walk, not jump to its target. A walk saves `from`, `start`, the target `x` and its end time `at`, and `simulate()` must not rewrite a walk that is still in progress.
- Start walks only after the field's first `on_size_change`, or the `left` transition has nothing to animate from.
- Restart the frame timer on every mode change (a generation counter), or the next frame waits for the old frame's time.
- Move Marcel to his new tab at the moment of the click, not after the run. The old tab's field stays open until the run ends, through `marcel.leaving`.
- Replace a field by opening the new one first: the new field closes the old one (`marcel.field.prev`) after its first layout. Closing first leaves a gap that shows as a flash.
- Watch only the window's size and state in `window.json`, not its position, or moving the window replaces the field.
- Measure checks that the layout still matches the key before it opens the field, because the side panel can change just after a space switch.
- Herdr keeps a window's top at least 48 px above the bottom of the app window and moves a lower one up. A field whose ground is closer than that to the bottom is opened taller, up to that line, with the grass drawn at its bottom.
- Windows block clicks: the field covers the bottom 12 px (62 px in Marcel's tab, more when it is opened taller) of the chat pane, and the host covers 2 × 2 px at the bottom-left of the window.
- In layouts without `sidebar`/`panel`/`main` nodes, or with other paddings, the field can sit a few px off. The palette's **Marcel: raise the ground** and **Marcel: lower the ground** (4 px a step) and **Marcel: reset the ground** move it.

## Done when

- "Marcel: let him in" posts "Marcel is here", and `herdr-app status` lists two `marcel` overlays (host and field).
- Every tab you open shows grass at the bottom of its chat pane, and switching tabs swaps it within about 1 s.
- In Marcel's tab he grazes, stages of grass disappear, and he walks between tufts with stepping legs.
- Clicking him makes him hop and run off the pane edge. His tab changes at once (`shared.json` → `marcel.tab`), and the old tab keeps its grass.
- Hiding the side panel reopens the field at the new width, with the same tufts.
- After quitting and reopening Herdr, he and the grass are where they were.
- Raising `version` in the GitHub copy of `files.json` produces the update notification, and clicking it installs the new files.
