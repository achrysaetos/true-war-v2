import "./planner.css";
import type { CreatePlanner, Recording, Vec } from "../shared/types.ts";
import { foresee, type Foresight } from "./foresight.ts";
import { byUnit, givesGround, Hand, type Grip, type Orders, type Sheet } from "./gestures.ts";
import { Pencil } from "./pencil.ts";
import { inksOf } from "../view/inks.ts";

/** Seconds the opening moves take when they are played over the map, and the rest before they start again. */
const LOOP = 7;
const REST = 1.6;

export const createPlanner: CreatePlanner = (host, field, scenario, plan, change, midway) => {
  host.classList.add("planner");
  const canvas = document.createElement("canvas");
  const foot = Object.assign(document.createElement("div"), { className: "foot" });
  const undo = Object.assign(document.createElement("button"), { textContent: "Undo", onclick: () => step(past, future) });
  const over = Object.assign(document.createElement("button"), { textContent: "Start over", onclick: startOver });
  const hint = document.createElement("p");
  foot.append(undo, over, hint);
  host.append(canvas, foot);

  const ink = canvas.getContext("2d")!;
  const hand = new Hand(scenario, 1, midway?.states);
  const pencil = new Pencil(ink, field, hand, inksOf(scenario));
  const enemy = byUnit(scenario.armies[1].plan);
  const first = byUnit(scenario.armies[0].plan);
  let sheet: Sheet = { orders: byUnit(plan), picked: [] };
  const past: Orders[] = [];
  const future: Orders[] = [];
  let recording: Recording | undefined;
  let foresight: Foresight;
  let hover: Grip = { on: "ground" };
  let grab: { grip: Grip; before: Sheet; from: Sheet; way: Vec[]; pointer: number } | undefined;
  let since = performance.now();
  let told = sheet.orders;

  const nameOf = (id: string, orders = sheet.orders) => {
    const { name, group } = scenario.units.find((u) => u.id === id)!;
    return hand.together(orders, id).length > 1 && group ? scenario.groups?.[group]?.name ?? name : name;
  };
  /** What the thing under the hand does, in one line. */
  const words = () => {
    const grip = grab?.grip ?? hover;
    const many = sheet.picked.length > 1;
    if (grip.on === "end") return many ? "Pull to widen or turn the whole line." : "Pull to widen or turn them.";
    if (grip.on === "middle") return "Pull to bow the line forward or back.";
    if (grip.on === "ground") {
      if (!grab && !sheet.picked.length) return midway ? "Drag a line to where it should go now. The rest goes on as it was." : "Drag a line to place it. Pull its arrow to draw its march.";
      return many ? "Whatever you do now, they all do." : "Drag a box round several to pick them together.";
    }
    const order = sheet.orders[grip.unit];
    if (grab && marching()) {
      if (hand.isBarred(grab.way.at(-1)!)) return "Nobody can cross here.";
      if (midway && hand.isFighting(grip.unit) && order.path.length) return givesGround(order.start, order.path) ? "They give ground to here, fighting." : "They are held in a fight. They march once it lets them go.";
      if (!midway && givesGround(order.start, order.path)) return "They hold until struck, then give ground to here.";
      if (order.target) return `They attack: ${nameOf(order.target, enemy)}.`;
      return order.path.length ? "They march where you draw. Go back over the line to rub it out." : "They hold their ground.";
    }
    if (grip.on === "arrow") return "Pull the arrow to draw their march.";
    const alone = many && sheet.picked.includes(grip.unit) && hand.together(sheet.orders, grip.unit).length > 1;
    const next = alone ? "Drag to move them together. Click to take out one unit."
      : midway ? "Drag them to where they should go now."
      : order.path.length ? "Drag to place them. Pull their arrow to change the march." : "They hold here. Drag to place them, or pull their arrow.";
    return `${nameOf(grip.unit)}. ${next}`;
  };
  const marching = () => {
    const grip = grab!.grip;
    if (grip.on === "arrow") return grab!.way.length > 1;
    return grip.on === "body" && sheet.orders[grip.unit].path !== grab!.from.orders[grip.unit].path;
  };
  /** While an arrow is drawn, the map shows where everyone will be by the time that line gets there. */
  const arrival = () => {
    const grip = grab!.grip;
    if (!("unit" in grip) || !marching() || !sheet.orders[grip.unit].path.length) return foresight.from;
    const guide = hand.guide(hand.pieces(sheet.orders).find((p) => p.units.includes(grip.unit))!);
    return foresight.moves.find((m) => m.id === guide)!.arrives;
  };
  const tell = () => {
    hint.textContent = words();
    undo.disabled = !past.length;
    over.disabled = same(sheet.orders, first);
  };
  const onPage = (e: MouseEvent): Vec => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const at = (e: MouseEvent) => field.toGround(onPage(e));
  const measure = () => {
    const [a, b] = [0, 100].map((x) => field.toGround({ x: canvas.clientWidth / 2 + x - 50, y: canvas.clientHeight / 2 }));
    hand.metres = Math.hypot(a.x - b.x, a.y - b.y) / 100;
  };
  const zoom = (place: Vec, factor: number) => {
    field.zoom(place, factor);
    measure();
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    // A pinch on a trackpad arrives as a small wheel turn with Control held.
    const turned = e.deltaY * (e.deltaMode === 1 ? 16 : 1) * (e.ctrlKey ? 0.01 : 0.002);
    zoom(onPage(e), Math.exp(-Math.max(-0.5, Math.min(0.5, turned))));
    if (!grab) hover = hand.feel(sheet, at(e));
    tell();
  };
  /** Fingers on the map. A second one turns a drag into a pinch, which lasts until all are lifted. */
  const fingers = new Map<number, Vec>();
  let pinching = false;
  const pinch = (e: PointerEvent) => {
    const span = () => {
      const [a, b] = [...fingers.values()];
      return { wide: Math.hypot(a.x - b.x, a.y - b.y), middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    };
    if (!fingers.has(e.pointerId)) return;
    const before = fingers.size === 2 ? span() : undefined;
    fingers.set(e.pointerId, onPage(e));
    if (!before) return;
    const after = span();
    zoom(after.middle, after.wide / Math.max(1, before.wide));
  };

  const down = (e: PointerEvent) => {
    if (e.pointerType === "touch") {
      fingers.set(e.pointerId, onPage(e));
      if (fingers.size > 1) {
        pinching = true;
        letGo();
      }
    }
    if (pinching) return canvas.setPointerCapture(e.pointerId);
    if (grab || e.button !== 0) return;
    hand.touch = e.pointerType === "touch";
    const p = at(e);
    const grip = hand.feel(sheet, p);
    const before = sheet;
    const joins = e.shiftKey && grip.on === "body" && !sheet.picked.includes(grip.unit);
    sheet = joins ? { ...sheet, picked: [...sheet.picked, ...hand.together(sheet.orders, grip.unit)] } : hand.press(sheet, grip);
    grab = { grip, before: joins ? sheet : before, from: sheet, way: [p], pointer: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
    tell();
  };
  const move = (e: PointerEvent) => {
    if (pinching) return pinch(e);
    const p = at(e);
    if (!grab) {
      hover = hand.feel(sheet, p);
      canvas.style.cursor = { ground: "crosshair", body: "move", arrow: "grab", end: "grab", middle: "ns-resize" }[hover.on];
      return tell();
    }
    if (e.pointerId !== grab.pointer) return;
    const start = grab.way[0];
    if (grab.way.length === 1 && Math.hypot(p.x - start.x, p.y - start.y) < 4 * hand.metres) return;
    grab.way.push(p);
    sheet = hand.drag(grab.from, grab.grip, grab.way);
    tell();
  };
  const lift = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (!fingers.size) pinching = false;
  };
  const up = (e: PointerEvent) => {
    lift(e);
    if (!grab || e.pointerId !== grab.pointer) return;
    if (grab.way.length === 1) {
      if (grab.grip.on === "body" && !e.shiftKey) sheet = hand.click(grab.before, grab.grip.unit);
    } else if (!same(sheet.orders, grab.from.orders)) {
      past.push(grab.from.orders);
      future.length = 0;
      since = performance.now();
    }
    grab = undefined;
    hover = e.pointerType === "mouse" ? hand.feel(sheet, at(e)) : { on: "ground" };
    tell();
  };
  const letGo = () => {
    if (!grab) return;
    sheet = grab.before;
    grab = undefined;
    tell();
  };
  function step(from: Orders[], to: Orders[]) {
    const orders = grab ? undefined : from.pop();
    if (!orders) return;
    to.push(sheet.orders);
    sheet = { ...sheet, orders };
    since = performance.now();
    tell();
  }
  function startOver() {
    past.push(sheet.orders);
    future.length = 0;
    sheet = { orders: first, picked: [] };
    since = performance.now();
    tell();
  }
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") letGo();
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
    e.preventDefault();
    if (e.shiftKey) step(future, past); else step(past, future);
  };

  const show = (now: number) => {
    frame = requestAnimationFrame(show);
    if (sheet.orders !== told) {
      told = sheet.orders;
      change(Object.values(told));
    }
    if (!recording) return;
    const [wide, high] = [canvas.clientWidth, canvas.clientHeight].map((n) => Math.round(n * devicePixelRatio));
    if (canvas.width !== wide || canvas.height !== high) Object.assign(canvas, { width: wide, height: high });
    measure();
    ink.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ink.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    pencil.draw({
      sheet, hover, held: grab?.grip, recording, foresight, first: midway && first,
      box: grab?.grip.on === "ground" && grab.way.length > 1 ? [grab.way[0], grab.way.at(-1)!] : undefined,
      seconds: grab ? arrival() : Math.min(1, (((now - since) / 1000) % (LOOP + REST)) / LOOP) * (foresight.until - foresight.from) + foresight.from,
    });
  };

  const stop = new AbortController();
  const { signal } = stop;
  canvas.addEventListener("pointerdown", down, { signal });
  canvas.addEventListener("pointermove", move, { signal });
  canvas.addEventListener("pointerup", up, { signal });
  canvas.addEventListener("pointercancel", (e) => (lift(e), letGo()), { signal });
  canvas.addEventListener("wheel", wheel, { signal, passive: false });
  addEventListener("keydown", key, { signal });
  tell();
  let frame = requestAnimationFrame(show);

  return {
    preview(next) {
      recording = next;
      foresight = foresee(next, scenario, midway?.time);
    },
    dispose() {
      stop.abort();
      cancelAnimationFrame(frame);
      canvas.remove();
      foot.remove();
    },
  };
};

const same = (a: Orders, b: Orders) => a === b || JSON.stringify(a) === JSON.stringify(b);
