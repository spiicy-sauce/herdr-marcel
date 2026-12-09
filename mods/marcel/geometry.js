import { openOverlay, settings } from "herdr";
import { SPRITE_W, paneEdges, belowPane, groundLift } from "./sim.js";

export const FIELD_H = 12;
export const MARCEL_FIELD_H = 62;

const WORK_PADDING = 8;
const WORK_GAP = 8;
const DIVIDER = 1;
const PANE_INSET = 6;
const GROUND_INSET = 1;
// Herdr keeps a window's top at least this far above the bottom of the app window,
// so a shorter field reaches up to it and draws its grass at its own bottom.
const WINDOW_KEEP = 48;

export function openField(windowW, windowH, tab, withMarcel, key) {
  const edges = paneEdges();
  const sidebarW = edges.sidebar ? edges.sidebar + DIVIDER : 0;
  const panelW = edges.panel ? edges.panel + WORK_GAP : 0;
  const left = sidebarW + WORK_PADDING + PANE_INSET;
  const width = Math.round(Math.max(SPRITE_W + 20, windowW - WORK_PADDING - panelW - PANE_INSET - left));
  const ground = windowH - (belowPane() ?? WORK_PADDING) - DIVIDER - GROUND_INSET - groundLift();
  const height = Math.max(withMarcel ? MARCEL_FIELD_H : FIELD_H, Math.ceil(ground - (windowH - WINDOW_KEEP)));
  // width and height are layout px, which Herdr scales by zoom; `at` is window px.
  const zoom = Number(settings().zoom ?? 1) || 1;
  return openOverlay({
    mod: "marcel", kind: "window", frame: "none", width, height,
    at: { x: Math.round(left * zoom), y: Math.round((ground - height) * zoom) },
    props: { field: true, tab, withMarcel, key, width, height },
  });
}
