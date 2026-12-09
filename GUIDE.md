# Marcel: guide

## Install

Ask your Herdr agent:

> Add the Herdr mod at github.com/spiicy-sauce/herdr-marcel, then run `herdr-app do mod.open '{"name":"marcel"}'`.

Or do it by hand:

```sh
git clone https://github.com/spiicy-sauce/herdr-marcel /tmp/herdr-marcel
cp -R /tmp/herdr-marcel/mods/marcel ~/.config/herdr-app/mods/marcel
herdr-app check ~/.config/herdr-app/mods/marcel
herdr-app do mod.open '{"name":"marcel"}'
```

You can also open the command palette and pick **Marcel: let him in**. You need to do this once: Herdr reopens Marcel on every start.

## Updates

Marcel checks this repo for a new version every few hours. When there is one, you get a notification: click it to update. You can also use the palette:

- **Marcel: check for updates**
- **Marcel: update now**

An update downloads the files listed in `mods/marcel/files.json` from this repo and writes them into `~/.config/herdr-app/mods/marcel/`. Herdr reloads him at once.

## Ground height

Marcel stands at the bottom of the chat pane, measured from your layout. If the grass sits too high or too low in your layout, use the palette:

- **Marcel: raise the ground** and **Marcel: lower the ground** move it 4 px a step.
- **Marcel: reset the ground** puts it back on the pane's bottom edge.

## What it does on your machine

- Runs `hc get <terminal> --json` to read when each tab's terminals were created. That sets how much grass a tab starts with.
- Reads `~/.config/herdr-app/window.json` to notice window resizes.
- Fetches `files.json`, and on update the mod's files, from `raw.githubusercontent.com/spiicy-sauce/herdr-marcel`.
- Writes only into `~/.config/herdr-app/mods/marcel/` (updates) and Herdr's shared state (`marcel`, `marcel.fields`, `marcel.field`, `marcel.ground`).
- Shows two windows with no frame: a 2 × 2 px helper at the bottom-left of the window, and the grass strip at the bottom of the chat pane. Clicks on the grass strip don't reach the terminal under it.

## Optional: show where he is

Marcel works without this. If you want an icon on his tab or his space, add this to your own copy of a tab bar or sidebar mod (`mod.clone` a shipped one first):

```js
const marcelTab = shared("marcel")?.tab;
// on a tab item c:
.when(c.id === marcelTab, el => el.child(svg("mods/marcel/icon.svg").size(16).text_color(theme().foreground)))
// on a space row w:
.when(w.tabs.some(c => c.id === marcelTab), el => el.child(svg("mods/marcel/icon.svg").size(15).text_color(theme().foreground)))
```

## Remove

```sh
rm -rf ~/.config/herdr-app/mods/marcel
```

## Releasing (for the maintainer)

Edit Marcel in `~/.config/herdr-app/mods/marcel`, then:

```sh
tools/release.py 1.0.1 "What changed."
git add -A && git commit -m "Marcel 1.0.1" && git push
```

`release.py` copies the live mod into `mods/marcel/`, sets the version and writes `files.json`. Friends get the update notification within a few hours.
