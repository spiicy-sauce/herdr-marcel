import { div } from "gpui-kit";
import { openOverlay, setShared, shared, hc, spaces, panes, appHome, readTextFile, nextCommand, checking, settings, notify, window as appWindow } from "herdr";
import { newField, simulate, marcel, setMarcel, fieldOverlay, setFieldOverlay, shownIn, layoutSig, activeTab, allTabs, groundLift, setGroundLift, GROUND_STEP } from "./sim.js";
import { checkForUpdate, installUpdate } from "./update.js";

const SESSION = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const PENDING_MS = 3000;
const SYNC_MS = 1000;
const STABLE_MS = 300;
const GRAZE_MS = 3 * 1000;
const UPDATE_CHECK_MS = 6 * 60 * 60 * 1000;
const UPDATE_FIRST_MS = 20 * 1000;

export const HOST_KEY = "marcel-host";

export function openHost() {
  return openOverlay({
    mod: "marcel", kind: "window", frame: "none", key: HOST_KEY, keep: true,
    width: 2, height: 2, at: { x: 0, y: 100000 }, props: { host: true },
  });
}

async function bornAt(terminals) {
  const times = await Promise.all(terminals.map(async (t) => {
    try {
      const r = await hc(["get", t, "--json"]);
      return Number(JSON.parse(r.stdout)?.created_ms) || null;
    } catch {
      return null;
    }
  }));
  const known = times.filter(Boolean);
  return known.length ? Math.min(...known) : Date.now();
}

function moveGround(step) {
  const lift = setGroundLift(step == null ? 0 : groundLift() + step);
  const body = lift > 0 ? `${lift} px above the pane's bottom edge.` : lift < 0 ? `${-lift} px below the pane's bottom edge.` : "On the pane's bottom edge.";
  notify({ title: "Marcel's ground", body, level: "info" });
}

export class Host {
  constructor(p) {
    this.p = p;
    this.looking = new Set();
  }

  init(cx) {
    if (checking()) return;
    for (const key of ["marcel.h", "marcel.trace", "marcel.beat", "marcel.graze"]) if (shared(key) != null) setShared(key, null);
    cx.timer.every(SYNC_MS, () => this.watchWindow());
    cx.timer.every(GRAZE_MS, () => {
      const tab = marcel().tab;
      if (tab && tab !== activeTab()) simulate(tab);
    });
    cx.timer.after(UPDATE_FIRST_MS, () => checkForUpdate(true));
    cx.timer.every(UPDATE_CHECK_MS, () => checkForUpdate(true));
    cx.spawn(async () => {
      for (;;) {
        const command = await nextCommand();
        if (command === "update") await installUpdate();
        if (command === "check") await checkForUpdate(false);
        if (command === "raise") moveGround(GROUND_STEP);
        if (command === "lower") moveGround(-GROUND_STEP);
        if (command === "reset") moveGround(null);
      }
    });
  }

  async watchWindow() {
    if (appWindow()?.visible === false) return;
    let size = "";
    try {
      const w = JSON.parse((await readTextFile(`${appHome()}/window.json`)) ?? "{}");
      size = `${w.state}|${Math.round(w.bounds?.[2] ?? 0)}x${Math.round(w.bounds?.[3] ?? 0)}`;
    } catch {
      size = "";
    }
    const sig = `${size}|${layoutSig()}|${settings().zoom ?? 1}`;
    const now = Date.now();
    if (sig !== this.rawSig) {
      this.rawSig = sig;
      this.rawAt = now;
      if (this.sig === undefined) this.sig = sig;
    } else if (sig !== this.sig && now - this.rawAt >= STABLE_MS) {
      this.sig = sig;
    }
    this.sync();
  }

  discover(tabs) {
    const fields = shared("marcel.fields") ?? {};
    if (Object.keys(fields).some((id) => !tabs.includes(id))) {
      setShared("marcel.fields", Object.fromEntries(Object.entries(fields).filter(([id]) => tabs.includes(id))));
    }
    const paneList = panes();
    for (const tab of tabs) {
      if (fields[tab]?.checked || this.looking.has(tab)) continue;
      this.looking.add(tab);
      const terms = paneList.filter((p) => p.tab === tab && p.terminal).map((p) => p.terminal);
      bornAt(terms).then((born) => {
        const now = shared("marcel.fields") ?? {};
        if (!now[tab]?.checked) setShared("marcel.fields", { ...now, [tab]: newField(born) });
        this.looking.delete(tab);
      });
    }
  }

  sync() {
    if (checking()) return;
    const tabs = allTabs();
    if (tabs.length === 0) return;
    this.discover(tabs);
    const state = marcel();
    if (!tabs.includes(state.tab)) {
      setMarcel({ tab: tabs[Math.floor(Math.random() * tabs.length)], pos: null });
      return;
    }
    const tab = activeTab();
    if (!tab || this.sig === undefined) return;
    const withMarcel = shownIn(tab);
    const layout = layoutSig();
    const key = [SESSION, tab, withMarcel ? 1 : 0, this.sig].join("|");
    const current = fieldOverlay();
    if (current.key === key && current.id && (current.id !== "pending" || Date.now() - current.at < PENDING_MS)) return;
    const prev = current.id && current.id !== "pending" ? current.id : current.prev ?? null;
    setFieldOverlay({ id: "pending", key, at: Date.now(), prev });
    openOverlay({ mod: "marcel", kind: "window", frame: "none", width: 1, height: 1, at: { x: 0, y: 0 }, props: { measure: true, key, tab, withMarcel, layout } });
  }

  render() {
    this.sync();
    return div().id("marcel-host").size(2);
  }
}
