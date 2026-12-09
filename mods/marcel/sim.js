import { setShared, shared, spaces, layout } from "herdr";

export const SPRITE_W = 64;
export const MUZZLE = 52;
export const MAX_TUFTS = 10;
export const FULL_TUFT = 3;
export const GRASS_VARIANTS = 6;
export const WALK_SPEED = 0.06;
export const CHEW_FRAMES = { up: 1400, down: 650, rounds: 3 };
export const BITE_MS = CHEW_FRAMES.up + CHEW_FRAMES.rounds * 2 * CHEW_FRAMES.down;

const HOUR = 60 * 60 * 1000;
const FILL = HOUR;
const TAU = FILL / 28;
const STAGES = MAX_TUFTS * FULL_TUFT;
const K = STAGES / Math.log(1 + FILL / TAU);
const MIN_SPACING = 0.022;
const SLOT_MARGIN = 18;
const DEFAULT_W = 800;
const AVOID_MS = 15 * 60 * 1000;

export function marcel() {
  return shared("marcel") ?? {};
}

export function setMarcel(patch) {
  const m = marcel();
  setShared("marcel", { tab: m.tab ?? null, pos: m.pos ?? null, avoid: m.avoid ?? null, leaving: m.leaving ?? null, ...patch });
}

export function shownIn(tab, now = Date.now()) {
  const m = marcel();
  return m.tab === tab || (m.leaving?.tab === tab && m.leaving.until > now);
}

function avoided(id) {
  const avoid = marcel().avoid;
  return Boolean(avoid && avoid.tab === id && avoid.until > Date.now());
}

export function fieldOverlay() {
  return shared("marcel.field") ?? {};
}

export function setFieldOverlay(value) {
  setShared("marcel.field", value);
}

function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

export function paneEdges() {
  const root = layout();
  const sidebar = findNode(root, "sidebar");
  const panel = findNode(root, "panel");
  return {
    sidebar: sidebar && !sidebar.hidden ? sidebar.size?.px ?? 0 : 0,
    panel: panel && !panel.hidden ? panel.size?.px ?? 0 : 0,
  };
}

function pathTo(node, id, path = []) {
  if (!node) return null;
  const here = [...path, node];
  if (node.id === id) return here;
  for (const child of node.children ?? []) {
    const found = pathTo(child, id, here);
    if (found) return found;
  }
  return null;
}

function bottomPadding(node) {
  const p = node.padding;
  if (typeof p === "number") return p;
  if (Array.isArray(p)) return Number(p.length >= 3 ? p[2] : p[0]) || 0;
  return 0;
}

/** Layout px between the bottom of the chat pane and the bottom of the window: the
 *  visible fixed-size blocks after it in each column that holds it, plus the bottom padding
 *  of each node that holds it. Null without a `main` node. */
export function belowPane() {
  const path = pathTo(layout(), "main");
  if (!path) return null;
  let below = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const node = path[i];
    below += bottomPadding(node);
    if (node.type !== "column") continue;
    const kids = node.children ?? [];
    for (const kid of kids.slice(kids.indexOf(path[i + 1]) + 1)) {
      if (!kid.hidden) below += kid.size?.px ?? 0;
    }
  }
  return below;
}

export const GROUND_STEP = 4;
const GROUND_LIFT_MAX = 400;

/** Layout px the person raised (positive) or lowered (negative) the ground with the palette. */
export function groundLift() {
  return Number(shared("marcel.ground")) || 0;
}

export function setGroundLift(px) {
  const lift = Math.max(-GROUND_LIFT_MAX, Math.min(GROUND_LIFT_MAX, Math.round(px)));
  setShared("marcel.ground", lift || null);
  return lift;
}

export function layoutSig() {
  const e = paneEdges();
  return `${Math.round(e.sidebar)},${Math.round(e.panel)},${belowPane() ?? ""},${groundLift()}`;
}

export function allTabs() {
  return spaces().flatMap((s) => s.tabs.map((t) => t.id));
}

export function activeTab() {
  return spaces().find((s) => s.active)?.tabs.find((t) => t.active)?.id ?? null;
}

function hashHour(h) {
  let x = Math.imul(h ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

export function asleepAt(t) {
  const hour = Math.floor(t / HOUR);
  const r = hashHour(hour);
  const len = (5 + (r % 501) / 100) * 60 * 1000;
  const start = hour * HOUR + ((r >>> 9) % Math.floor(HOUR - len));
  return t >= start && t < start + len ? { start, end: start + len } : null;
}

function curveAge(stages) {
  return TAU * (Math.exp(stages / K) - 1);
}

function curveStages(age) {
  return Math.min(STAGES, K * Math.log(1 + Math.max(0, age) / TAU));
}

function spawnAt(tufts) {
  let best = 0.5;
  let bestGap = -1;
  for (let i = 0; i < 30; i++) {
    const near = tufts.length > 0 && Math.random() < 0.45 ? tufts[Math.floor(Math.random() * tufts.length)] : null;
    const offset = (0.025 + Math.random() * 0.07) * (Math.random() < 0.5 ? -1 : 1);
    const p = near ? Math.min(0.99, Math.max(0.01, near.p + offset)) : 0.01 + Math.random() * 0.98;
    const gap = tufts.reduce((g, t) => Math.min(g, Math.abs(t.p - p)), 1);
    if (gap >= MIN_SPACING) return p;
    if (gap > bestGap) { best = p; bestGap = gap; }
  }
  return best;
}

function newTuft(field) {
  return { id: field.next++, p: spawnAt(field.tufts), n: 1, v: Math.floor(Math.random() * GRASS_VARIANTS), s: 0.8 + Math.random() * 0.45 };
}

export function newField(born) {
  return { born, at: born, credit: 0, tufts: [], next: 0, w: DEFAULT_W, checked: true };
}

function normalize(f) {
  return {
    ...f,
    w: f.w ?? DEFAULT_W,
    tufts: f.tufts.slice(0, MAX_TUFTS).map((t) => ({
      ...t,
      v: t.v ?? t.id % GRASS_VARIANTS,
      s: t.s ?? 0.8 + ((t.id * 37) % 45) / 100,
    })),
  };
}

function grow(field, now) {
  const f = { ...field, tufts: field.tufts.map((t) => ({ ...t })) };
  if (now <= f.at) return f;
  const have = f.tufts.reduce((n, t) => n + t.n, 0);
  let stages = f.credit + curveStages(curveAge(have) + (now - f.at)) - have;
  f.at = now;
  while (stages >= 1) {
    const growing = f.tufts.find((t) => t.n < FULL_TUFT);
    if (growing) growing.n += 1;
    else if (f.tufts.length < MAX_TUFTS) f.tufts.push(newTuft(f));
    else { stages = 0; break; }
    stages -= 1;
  }
  f.credit = Math.max(0, stages);
  return f;
}

export function saveField(tab, field) {
  setShared("marcel.fields", { ...(shared("marcel.fields") ?? {}), [tab]: field });
}

export function fieldFor(tab, now = Date.now()) {
  const stored = (shared("marcel.fields") ?? {})[tab];
  if (!stored?.checked || !Array.isArray(stored.tufts)) return null;
  const field = grow(normalize(stored), now);
  const before = stored.tufts.map((t) => t.n).join();
  if (field.tufts.map((t) => t.n).join() !== before || field.credit !== stored.credit) saveField(tab, field);
  return field;
}

export function grassIn(tab) {
  return (fieldFor(tab)?.tufts ?? []).reduce((n, t) => n + t.n, 0);
}

export function eat(field, tuftId) {
  const tuft = field.tufts.find((t) => t.id === tuftId);
  if (!tuft || tuft.n <= 0) return false;
  tuft.n -= 1;
  if (tuft.n === 0) field.tufts = field.tufts.filter((t) => t.id !== tuftId);
  return true;
}

export function hasGrass(field, tuftId) {
  return field.tufts.some((t) => t.id === tuftId && t.n > 0);
}

export function tuftX(field, tuft) {
  return SLOT_MARGIN + tuft.p * (field.w - 2 * SLOT_MARGIN);
}

export function nextTuft(field, x) {
  const spots = [];
  for (const tuft of field.tufts) {
    if (tuft.n <= 0) continue;
    const at = tuftX(field, tuft);
    for (const [sx, facing] of [[at - MUZZLE, "r"], [at - (SPRITE_W - MUZZLE), "l"]]) {
      if (sx >= 0 && sx <= field.w - SPRITE_W) spots.push({ x: sx, facing, tuft: tuft.id });
    }
  }
  spots.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
  return spots[0] ?? null;
}

export function otherTabsHaveGrass(tab) {
  return allTabs().some((id) => id !== tab && !avoided(id) && grassIn(id) > 0);
}

export function moveMarcel(fromTab, fled = false, leaveMs = 0) {
  const tabs = allTabs();
  if (tabs.length === 0) return;
  const others = tabs.filter((id) => id !== fromTab);
  const allowed = others.filter((id) => !avoided(id));
  const choices = allowed.length ? allowed : others.length ? others : tabs;
  const weights = choices.map((id) => grassIn(id));
  let roll = Math.random() * weights.reduce((n, w) => n + w, 0);
  let tab = choices[Math.floor(Math.random() * choices.length)];
  for (let i = 0; roll > 0 && i < choices.length; i++) {
    roll -= weights[i];
    if (roll <= 0) tab = choices[i];
  }
  const now = Date.now();
  setMarcel({
    tab,
    pos: null,
    leaving: leaveMs > 0 ? { tab: fromTab, until: now + leaveMs } : null,
    ...(fled ? { avoid: { tab: fromTab, until: now + AVOID_MS } } : {}),
  });
}

export function simulate(tab, now = Date.now()) {
  const field = fieldFor(tab, now);
  if (!field) return;
  const pos = marcel().pos;
  if (!pos) {
    const start = nextTuft(field, Math.random() * field.w);
    setMarcel({ pos: start ? { ...start, at: now } : { x: Math.random() * (field.w - SPRITE_W), facing: "r", tuft: null, at: now } });
    return;
  }
  if ((pos.at ?? now) >= now) return;
  let { x, facing, tuft } = pos;
  let t = pos.at;
  let ate = false;
  while (t < now) {
    const nap = asleepAt(t);
    if (nap) {
      t = Math.min(now, nap.end);
      continue;
    }
    if (hasGrass(field, tuft)) {
      if (t + BITE_MS > now) break;
      t += BITE_MS;
      ate = eat(field, tuft) || ate;
      continue;
    }
    const next = nextTuft(field, x);
    if (!next) {
      if (ate) saveField(tab, field);
      if (otherTabsHaveGrass(tab)) moveMarcel(tab);
      else setMarcel({ pos: { x, facing, tuft: null, at: now } });
      return;
    }
    const dur = Math.abs(next.x - x) / WALK_SPEED;
    if (t + dur > now) {
      facing = next.x > x ? "r" : "l";
      x += Math.sign(next.x - x) * (now - t) * WALK_SPEED;
      t = now;
      break;
    }
    t += dur;
    ({ x, facing, tuft } = next);
  }
  if (ate) saveField(tab, field);
  if (x !== pos.x || facing !== pos.facing || tuft !== pos.tuft || t !== pos.at) setMarcel({ pos: { x, facing, tuft, at: t } });
}
