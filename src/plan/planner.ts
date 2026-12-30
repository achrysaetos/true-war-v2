import "./planner.css";
import type { CreatePlanner, Recording, Vec } from "../shared/types.ts";
import { foresee, type Foresight } from "./foresight.ts";
import { byUnit, givesGround, Hand, type Grip, type Orders, type Sheet } from "./gestures.ts";
import { Pencil } from "./pencil.ts";

/** Seconds the opening moves take when they are played over the map, and the rest before they start again. */
const LOOP = 7;
const REST = 1.6;

export const createPlanner: CreatePlanner = (host, field, scenario, plan, change) => {
  host.classList.add("planner");
  const canvas = document.createElement("canvas");
  const foot = Object.assign(document.createElement("div"), { className: "foot" });
  const undo = Object.assign(document.createElement("button"), { textContent: "Undo", onclick: () => step(past, future) });
  const over = Object.assign(document.createElement("button"), { textContent: "Start over", onclick: startOver });
  const hint = document.createElement("p");
  foot.append(undo, over, hint);
  host.append(canvas, foot);

  const ink = canvas.getContext("2d")!;
  const hand = new Hand(scenario, 1);
  const pencil = new Pencil(ink, field, hand);
  const first = byUnit(scenario.armies[0].plan);
  let sheet: Sheet = { orders: byUnit(plan), picked: [] };
  const past: Orders[] = [];
  const future: Orders[] = [];
  let recording: Recording | undefined;
  let foresight: Foresight;
  let hover: Grip = { on: "ground" };
  let grab: { grip: Grip; from: Sheet; way: Vec[]; pointer: number } | undefined;
  let since = performance.now();
  let told = sheet.orders;

  /** What the thing under the hand does, in one line. */
  const words = () => {
    const grip = grab?.grip ?? hover;
    const many = sheet.picked.length > 1;
    if (grip.on === "end") return many ? "Pull to spread or turn the whole line." : "Pull to widen or turn the line.";
    if (grip.on === "ground") return many ? "Whatever you do to one, they all do." : "Drag a unit to place it. Pull its arrow to draw its march.";
    const order = sheet.orders[grip.unit];
    if (grab && order.path !== grab.from.orders[grip.unit].path) {
      if (hand.wet(grab.way.at(-1)!)) return "Nobody can cross the river.";
      if (givesGround(order)) return "They hold until struck, then give ground to here.";
      if (order.target) return `They attack ${scenario.units.find((u) => u.id === order.target)!.name}.`;
      return order.path.length ? "They march where you draw. Go back over the line to rub it out." : "They hold their ground.";
    }
    if (grip.on === "arrow") return "Pull the arrow to draw their march.";
    return many && sheet.picked.includes(grip.unit) ? "Drag to move them together."
      : !order.path.length ? "They hold here and strike whoever enters the ring. Drag to place them." : "Drag to place them. Pull their arrow to send them off.";
  };
  /** While an arrow is drawn, the map shows where everyone will be by the time that unit gets there. */
  const arrival = () => {
    const grip = grab!.grip;
    if (grip.on === "ground" || grip.on === "end" || !sheet.orders[grip.unit].path.length) return 0;
    if (sheet.orders[grip.unit].path === grab!.from.orders[grip.unit].path) return 0;
    return foresight.moves[scenario.units.findIndex((u) => u.id === grip.unit)].arrives;
  };
  const tell = () => {
    hint.textContent = words();
    undo.disabled = !past.length;
    over.disabled = same(sheet.orders, first);
  };
  const at = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return field.toGround({ x: e.clientX - box.left, y: e.clientY - box.top });
  };

  const down = (e: PointerEvent) => {
    if (grab || e.button !== 0) return;
    hand.reach = e.pointerType === "mouse" ? 14 : 26;
    const p = at(e);
    const grip = hand.feel(sheet, p);
    const joins = e.shiftKey && grip.on === "body" && !sheet.picked.includes(grip.unit);
    sheet = joins ? { ...sheet, picked: [...sheet.picked, grip.unit] } : hand.press(sheet, grip);
    grab = { grip, from: sheet, way: [p], pointer: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
    tell();
  };
  const move = (e: PointerEvent) => {
    const p = at(e);
    if (!grab) {
      hover = hand.feel(sheet, p);
      canvas.style.cursor = { ground: "crosshair", body: "move", arrow: "grab", end: "grab" }[hover.on];
      return tell();
    }
    if (e.pointerId !== grab.pointer) return;
    const start = grab.way[0];
    if (grab.way.length === 1 && Math.hypot(p.x - start.x, p.y - start.y) < 4 * hand.metres) return;
    grab.way.push(p);
    sheet = hand.drag(grab.from, grab.grip, grab.way);
    tell();
  };
  const up = (e: PointerEvent) => {
    if (!grab || e.pointerId !== grab.pointer) return;
    if (!same(sheet.orders, grab.from.orders)) {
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
    sheet = grab.from;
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
    const [a, b] = [0, 100].map((x) => field.toGround({ x: canvas.clientWidth / 2 + x - 50, y: canvas.clientHeight / 2 }));
    hand.metres = Math.hypot(a.x - b.x, a.y - b.y) / 100;
    ink.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ink.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    pencil.draw({
      sheet, hover, held: grab?.grip, recording, foresight,
      box: grab?.grip.on === "ground" && grab.way.length > 1 ? [grab.way[0], grab.way.at(-1)!] : undefined,
      seconds: grab ? arrival() : Math.min(1, (((now - since) / 1000) % (LOOP + REST)) / LOOP) * foresight.until,
    });
  };

  const stop = new AbortController();
  const { signal } = stop;
  canvas.addEventListener("pointerdown", down, { signal });
  canvas.addEventListener("pointermove", move, { signal });
  canvas.addEventListener("pointerup", up, { signal });
  canvas.addEventListener("pointercancel", letGo, { signal });
  addEventListener("keydown", key, { signal });
  tell();
  let frame = requestAnimationFrame(show);

  return {
    preview(next) {
      recording = next;
      foresight = foresee(next, scenario);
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
