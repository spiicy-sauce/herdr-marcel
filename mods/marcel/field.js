import { div, svg } from "gpui-kit";
import { closeOverlay, checking, theme, window as appWindow } from "herdr";
import { FIELD_H, MARCEL_FIELD_H } from "./geometry.js";
import {
  SPRITE_W, WALK_SPEED, CHEW_FRAMES,
  marcel, setMarcel, fieldOverlay, setFieldOverlay,
  fieldFor, saveField, eat, hasGrass, nextTuft, tuftX, otherTabsHaveGrass, moveMarcel, simulate, asleepAt,
} from "./sim.js";

const SPRITE_H = 48;
const GRASS_W = 12;
const GRASS_H = 9;
const HOP_PX = 10;
const HOP_AIR_MS = 130;
const RUN_SPEED = 0.32;
const LEAVE_SPEED = 0.05;
const LEAVE_DELAY_MS = 900;
const REGROW_MS = 60 * 1000;
const SLEEP_CHECK_MS = 10 * 1000;
const STALE_CHECK_MS = 5000;

const CHEW = [];
for (let i = 0; i < CHEW_FRAMES.rounds; i++) CHEW.push(["graze-down", CHEW_FRAMES.down], ["graze-chew", CHEW_FRAMES.down]);

const FRAMES = {
  graze: [["graze-up", CHEW_FRAMES.up], ...CHEW],
  rest: [["graze-up", 60000]],
  sleep: [["sleep", 60000]],
  walk: [["walk-a", 170], ["walk-b", 170]],
  hop: [["leap", 2 * HOP_AIR_MS]],
  run: [["leap", 150], ["tuck", 150]],
};

export class Field {
  constructor(p) {
    this.p = p;
  }

  init(cx) {
    this.width = this.p.width ?? 400;
    this.withMarcel = Boolean(this.p.withMarcel);
    this.height = this.p.height ?? (this.withMarcel ? MARCEL_FIELD_H : FIELD_H);
    this.field = { tufts: [], w: this.width };
    if (checking()) {
      this.withMarcel = false;
      return;
    }
    this.field = this.fit() ?? this.field;
    cx.timer.every(STALE_CHECK_MS, () => this.dropIfStale());
    cx.timer.every(REGROW_MS, (cx) => this.regrow(cx));
    if (!this.withMarcel) return;
    if (marcel().tab !== this.p.tab) {
      this.withMarcel = false;
      return;
    }
    this.place();
    this.frame = 0;
    this.gen = 0;
    this.tick(cx);
    cx.timer.every(SLEEP_CHECK_MS, (cx) => this.checkSleep(cx));
  }

  fit() {
    const field = fieldFor(this.p.tab);
    if (!field || field.w === this.width) return field;
    const pos = marcel().pos;
    if (pos && marcel().tab === this.p.tab && field.w > SPRITE_W) {
      setMarcel({ pos: { ...pos, x: pos.x * (this.width - SPRITE_W) / (field.w - SPRITE_W) } });
    }
    field.w = this.width;
    saveField(this.p.tab, field);
    return field;
  }

  place() {
    if (marcel().pos) simulate(this.p.tab);
    this.field = fieldFor(this.p.tab) ?? this.field;
    const pos = marcel().pos;
    const now = Date.now();
    if (!pos) {
      const fromLeft = Math.random() < 0.5;
      this.x = fromLeft ? -SPRITE_W - 4 : this.width + 4;
      this.facing = fromLeft ? "r" : "l";
      this.tuft = null;
      this.pendingWalk = nextTuft(this.field, this.x)
        ?? { x: Math.round(SPRITE_W / 2 + Math.random() * (this.width - 2 * SPRITE_W)), facing: this.facing, tuft: null };
    } else if (pos.from != null && pos.at > now && pos.at > pos.start) {
      const k = Math.min(1, Math.max(0, (now - pos.start) / (pos.at - pos.start)));
      this.x = pos.from + (pos.x - pos.from) * k;
      this.facing = pos.x > pos.from ? "r" : "l";
      this.tuft = pos.tuft;
      this.pendingWalk = { x: pos.x, facing: pos.facing, tuft: pos.tuft };
    } else {
      this.x = Math.max(0, Math.min(this.width - SPRITE_W, pos.x));
      this.facing = pos.facing ?? "r";
      this.tuft = pos.tuft;
    }
    this.mode = this.pendingWalk ? "walk" : asleepAt(now) ? "sleep" : hasGrass(this.field, this.tuft) ? "graze" : "rest";
  }

  laidOut(cx) {
    if (this.started) return;
    this.started = true;
    const overlay = fieldOverlay();
    if (overlay.id === this.p.overlay && overlay.prev && overlay.prev !== this.p.overlay) {
      closeOverlay(overlay.prev);
      setFieldOverlay({ ...overlay, prev: null });
    }
    if (!this.withMarcel || checking()) return;
    cx.timer.after(80, (cx) => {
      const next = this.pendingWalk;
      this.pendingWalk = null;
      if (next) this.walkTo(next, cx);
      else this.decide(cx);
    });
  }

  tick(cx) {
    const gen = this.gen;
    const frames = FRAMES[this.mode];
    cx.timer.after(frames[this.frame % frames.length][1], (cx) => {
      if (gen !== this.gen) return;
      if (appWindow()?.visible !== false) {
        this.frame = (this.frame + 1) % FRAMES[this.mode].length;
        if (this.frame === 0 && this.mode === "graze") this.bite(cx);
        cx.notify();
      }
      if (gen === this.gen) this.tick(cx);
    });
  }

  enter(mode, cx) {
    this.mode = mode;
    this.frame = 0;
    this.gen = (this.gen ?? 0) + 1;
    this.tick(cx);
    if (mode === "graze" || mode === "rest" || mode === "sleep") this.savePos();
    cx.notify();
  }

  savePos() {
    setMarcel({ pos: { x: this.here(), facing: this.facing, tuft: this.tuft ?? null, at: Date.now() } });
  }

  decide(cx) {
    if (this.exiting) return;
    if (asleepAt(Date.now())) return this.enter("sleep", cx);
    if (hasGrass(this.field, this.tuft)) return this.enter("graze", cx);
    const next = nextTuft(this.field, this.here());
    if (next) return this.walkTo(next, cx);
    if (otherTabsHaveGrass(this.p.tab)) {
      this.exiting = true;
      cx.timer.after(LEAVE_DELAY_MS, (cx) => this.exit(false, cx));
      return;
    }
    this.tuft = null;
    this.enter("rest", cx);
  }

  bite(cx) {
    const field = fieldFor(this.p.tab);
    if (!field) return;
    if (eat(field, this.tuft)) saveField(this.p.tab, field);
    this.field = field;
    if (hasGrass(field, this.tuft)) this.savePos();
    else this.decide(cx);
  }

  here(now = Date.now()) {
    const m = this.motion;
    if (!m || now >= m.start + m.ms) return this.x;
    return m.from + (m.to - m.from) * Math.max(0, (now - m.start) / m.ms);
  }

  walkTo(next, cx) {
    const start = Date.now();
    const from = this.here(start);
    this.moveMs = Math.round(Math.abs(next.x - from) / WALK_SPEED);
    this.moveEasing = "linear";
    this.motion = { from, to: next.x, start, ms: this.moveMs };
    this.facing = next.x > from ? "r" : next.x < from ? "l" : next.facing;
    this.x = next.x;
    this.tuft = next.tuft;
    setMarcel({ pos: { x: next.x, facing: next.facing, tuft: next.tuft ?? null, at: start + this.moveMs, from, start } });
    this.enter("walk", cx);
    cx.timer.after(this.moveMs, (cx) => {
      if (this.mode !== "walk" || this.exiting) return;
      this.facing = next.facing;
      this.decide(cx);
    });
  }

  checkSleep(cx) {
    if (this.exiting) return;
    const asleep = Boolean(asleepAt(Date.now()));
    if (asleep && (this.mode === "graze" || this.mode === "rest")) this.enter("sleep", cx);
    else if (!asleep && this.mode === "sleep") this.decide(cx);
  }

  regrow(cx) {
    this.field = fieldFor(this.p.tab) ?? this.field;
    cx.notify();
    if (this.withMarcel && this.mode === "rest") this.decide(cx);
  }

  exit(flee, cx) {
    this.exiting = true;
    const now = Date.now();
    const from = this.here(now);
    this.facing = from + SPRITE_W / 2 < this.width / 2 ? "l" : "r";
    const end = this.facing === "r" ? this.width + 10 : -SPRITE_W - 10;
    this.moveMs = Math.max(300, Math.round(Math.abs(end - from) / (flee ? RUN_SPEED : LEAVE_SPEED)));
    this.moveEasing = flee ? "ease-in" : "linear";
    this.motion = null;
    this.x = end;
    moveMarcel(this.p.tab, flee, this.moveMs + 100);
    if (!flee) return this.enter("walk", cx);
    this.lift = -HOP_PX;
    this.enter("hop", cx);
    cx.timer.after(HOP_AIR_MS, (cx) => { this.lift = 0; cx.notify(); });
    cx.timer.after(2 * HOP_AIR_MS, (cx) => this.enter("run", cx));
  }

  click(cx) {
    if (this.exiting || this.mode === "sleep") return;
    this.exit(true, cx);
  }

  dropIfStale() {
    const overlay = fieldOverlay();
    if (overlay.id !== this.p.overlay && overlay.prev !== this.p.overlay) closeOverlay(this.p.overlay);
  }

  async close() {
    const overlay = fieldOverlay();
    if (overlay.id === this.p.overlay) setFieldOverlay({ ...overlay, id: null });
    else if (overlay.prev === this.p.overlay) setFieldOverlay({ ...overlay, prev: null });
  }

  sheep(ink) {
    const frames = FRAMES[this.mode];
    const [name] = frames[this.frame % frames.length];
    const lift = this.lift ?? 0;
    return div().id("marcel-sprite").absolute().top(this.height - SPRITE_H + lift).left(this.x).w(SPRITE_W).h(SPRITE_H)
      .transition("left", { duration: Math.max(1, this.moveMs ?? 0), easing: this.moveEasing ?? "linear" })
      .transition("top", { duration: HOP_AIR_MS, easing: lift ? "ease-out" : "ease-in" })
      .when(this.mode !== "sleep" && !this.exiting, (el) => el.cursor_pointer())
      .tooltip(this.mode === "sleep" ? "Marcel is asleep" : "Marcel")
      .on_click((_e, cx) => { cx.stop_propagation(); this.click(cx); })
      .child(svg(`mods/marcel/${name}-${this.facing}.svg`).absolute().left(0).top(0).w(SPRITE_W).h(SPRITE_H).text_color(ink));
  }

  grass(ink) {
    const field = { ...this.field, w: this.width };
    return field.tufts.filter((g) => g.n > 0).map((g) => {
      const w = Math.round(GRASS_W * g.s);
      const h = Math.round(GRASS_H * g.s);
      return svg(`mods/marcel/grass-${g.v}-${Math.min(3, g.n)}.svg`).absolute()
        .left(Math.round(tuftX(field, g) - w / 2)).top(this.height - h).w(w).h(h).text_color(ink);
    });
  }

  render() {
    const ink = theme().foreground;
    return div().id("marcel-field").relative().w(this.width).h(this.height).overflow_hidden()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_size_change((_size, cx) => this.laidOut(cx))
      .when(this.withMarcel, (el) => el.child(this.sheep(ink)))
      .children(this.grass(ink));
  }
}
