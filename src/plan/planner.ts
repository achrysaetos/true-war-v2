import "./planner.css";
import { element } from "../app/dom.ts";
import { stands, type CreatePlanner, type Recording, type Side, type Vec } from "../shared/types.ts";
import { foresee, type Foresight } from "./foresight.ts";
import { byUnit, givesGround, Hand, type Grip, type Orders, type Sheet } from "./gestures.ts";
import { Pencil } from "./pencil.ts";
import { called, capital, KIND } from "../shared/called.ts";
import { clock } from "../shared/moment.ts";
import { drawnUp } from "../view/closer.ts";
import { inksOf } from "../view/inks.ts";

/** Seconds the opening moves take when they are played over the map, and the rest before they start again. */
const LOOP = 7;
const REST = 1.6;

/** Some of the men, as the line at the foot of the map names them. */
type Name = { side: Side; name: string; about?: string };

export const createPlanner: CreatePlanner = (host, field, scenario, plan, change, midway) => {
  host.classList.add("planner");
  const canvas = element("canvas"), hint = element("span");
  const undo = element("button", { textContent: "Undo", onclick: () => step(past, future) });
  const over = element("button", { textContent: "Start over", onclick: startOver });
  const foot = element("div", { className: "foot" }, undo, over, element("p", {}, hint));
  host.append(canvas, foot);

  const ink = canvas.getContext("2d")!;
  const hand = new Hand(scenario, 1, midway?.states);
  hand.touch = matchMedia("(pointer: coarse)").matches;
  const men = drawnUp(scenario);
  const pencil = new Pencil(ink, field, hand, inksOf(scenario));
  const enemy = byUnit(scenario.armies[1].plan);
  const first = byUnit(scenario.armies[0].plan);
  const unitOf = (id: string) => scenario.units.find((u) => u.id === id)!;
  let sheet: Sheet = { orders: byUnit(plan), picked: [] };
  const past: Orders[] = [];
  const future: Orders[] = [];
  let recording: Recording | undefined;
  let foresight: Foresight | undefined;
  let hover: Grip = { on: "ground" };
  let grab: { grip: Grip; before: Sheet; from: Sheet; way: Vec[]; pointer: number } | undefined;
  let since = performance.now();
  let told = sheet.orders;

  /** Who acts together with this unit: name, number, kind and leader. */
  const who = (id: string): Name => {
    const orders = id in enemy ? enemy : sheet.orders;
    const together = hand.together(orders, id);
    const all = sheet.picked.includes(id) ? together.filter((one) => sheet.picked.includes(one)) : together;
    const men = Math.round(all.reduce((sum, one) => sum + unitOf(one).men, 0) * stands(scenario, unitOf(id).side));
    const name = hand.called(all);
    const kinds = new Set(all.map((one) => KIND[unitOf(one).kind]));
    const [kind] = kinds;
    const arms = kinds.size === 1 && kind && !name.toLowerCase().includes(kind) ? kind : "men";
    const leader = scenario.groups?.[unitOf(id).group ?? ""]?.leader;
    const under = leader && all.includes(leader.with) && !name.includes(leader.name) ? ` under ${leader.name}` : "";
    const worth = [...new Set(all.flatMap((one) => unitOf(one).worth ?? []))].map((w) => `, ${w}`).join("");
    return { side: unitOf(id).side, name, about: `${men.toLocaleString("en")} ${arms}${under}${worth}` };
  };
  const when = (time: number) => `${midway ? "at" : "after"} ${clock(time)}`;
  /** The same people inside a sentence. */
  const spoken = (id: string): Name => {
    const { side, name } = who(id);
    return { side, name: called(name) };
  };
  /** Who ends their way before they get where their arrow leads. */
  const met = (id: string, after = ""): (string | Name)[] | undefined => {
    const piece = hand.pieces(sheet.orders).find((p) => p.units.includes(id))!;
    const guide = hand.guide(piece);
    const move = foresight?.moves.find((m) => m.id === guide);
    if (!move?.foe || hand.walked(piece, sheet.orders[guide], move) === undefined) return undefined;
    const foe = spoken(move.foe.id);
    return move.foe.shunned ? ["They will turn aside to keep away from ", foe, ` ${when(move.until)}.`] : [{ ...foe, name: capital(foe.name) }, ` will meet them on the way, ${when(move.until)}.${after}`];
  };
  /** What a fight makes of the orders of those who are in it. */
  const bound = (id: string): string | undefined => {
    const { start, path, target } = sheet.orders[id];
    if (!midway || !path.length || !hand.isFighting(id)) return undefined;
    return givesGround(start, path, target) ? "They give ground to here, fighting." : "They are held in a fight. They march once it lets them go.";
  };
  /** What the thing under the hand does, in one line. Names are written in the ink of their army. */
  const words = (): (string | Name)[] => {
    const grip = grab?.grip ?? hover;
    const many = sheet.picked.length > 1;
    const [lead] = sheet.picked.map((id) => sheet.orders[id]);
    if (grab && grip.on === "end" && givesGround(lead.start, lead.path, lead.target)) return ["Their arrow leads behind them now: they hold until struck, then give ground."];
    if (grip.on === "end") return [many ? "Pull to widen or turn the whole line." : "Pull to widen or turn them."];
    if (grip.on === "middle") return ["Pull to bow the line forward or back."];
    if (grip.on === "ground") {
      if (!grab && grip.foe) return [who(grip.foe), "Pull an arrow onto them to attack them."];
      if (many) return ["Whatever you do now, they all do."];
      if (grab) return ["Drag a box round several to pick them together."];
      if (!past.length && midway) return ["Drag ", { side: 0, name: "your men" }, " to where they should go now. The rest go on as they were."];
      if (!past.length) return ["Drag ", { side: 0, name: "your men" }, " to place them. Pull their arrows to draw their march."];
      return [`Drag a box round several to pick them together. ${hand.touch ? "Spread two fingers" : "Turn the wheel"} to look closer.`];
    }
    const order = sheet.orders[grip.unit];
    if (grab && marching()) {
      if (hand.isBarred(grab.way.at(-1)!)) return ["Nobody can cross here."];
      const held = bound(grip.unit);
      if (held) return [held];
      if (!midway && givesGround(order.start, order.path, order.target)) return ["They hold until struck, then give ground to here."];
      const surprise = met(grip.unit, " If they win, they march on.");
      if (surprise) return surprise;
      if (order.target) return ["They attack ", spoken(order.target), "."];
      return [order.path.length ? "They march where you draw. Go back over the line to rub it out." : "They hold their ground."];
    }
    if (grip.on === "arrow") return [who(grip.unit), ...met(grip.unit) ?? [bound(grip.unit) ?? (grip.rest ? "Pull the arrow aside to bend their march." : "Pull the arrow to draw their march.")]];
    const alone = many && sheet.picked.includes(grip.unit) && hand.together(sheet.orders, grip.unit).length > 1;
    const next = !hand.moves(grip.unit) ? (midway ? "They can't move." : "They can't march. Drag to place them, and they shoot from there.")
      : alone ? `Drag to move them together. ${hand.touch ? "Tap" : "Click"} to take out one unit.`
      : midway ? bound(grip.unit) ?? "Drag them to where they should go now."
      : order.path.length ? "Drag to place them. Pull their arrow to change the march." : "They hold here. Drag to place them, or pull their arrow.";
    return [who(grip.unit), ...(met(grip.unit) ?? [next])];
  };
  const marching = () => {
    const grip = grab!.grip;
    if (grip.on === "arrow") return grab!.way.length > 1;
    return grip.on === "body" && grab!.way.length > 1 && sheet.orders[grip.unit].start === grab!.from.orders[grip.unit].start;
  };
  /** While an arrow is drawn, the map shows where everyone will be by the time that line gets there. */
  const arrival = () => {
    const grip = grab!.grip;
    if (!("unit" in grip) || !marching() || !sheet.orders[grip.unit].path.length) return foresight!.from;
    const guide = hand.guide(hand.pieces(sheet.orders).find((p) => p.units.includes(grip.unit))!);
    return foresight!.moves.find((m) => m.id === guide)!.arrives;
  };
  const tell = () => {
    hint.replaceChildren(...words().flatMap((word) => {
      if (typeof word === "string") return [word];
      const name = element("b", { className: `side-${word.side}`, textContent: word.name });
      return word.about ? [name, `. ${word.about}. `] : [name];
    }));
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
  const zoom = (place: Vec, factor: number, to = place) => {
    field.zoom(place, factor, to);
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
  /** Where the map is held while another button than the first pulls it along. */
  let held: Vec | undefined;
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
    zoom(before.middle, after.wide / Math.max(1, before.wide), after.middle);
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
    if (!grab && e.button !== 0) {
      held = onPage(e);
      return canvas.setPointerCapture(e.pointerId);
    }
    if (grab || held) return;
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
    if (held) return zoom(held, 1, (held = onPage(e)));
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
    held = undefined;
    if (!fingers.size) pinching = false;
  };
  const up = (e: PointerEvent) => {
    lift(e);
    if (!grab || e.pointerId !== grab.pointer) return;
    const { grip } = grab;
    const tapped = grab.way.length === 1;
    if (tapped) {
      // A handle is only ever pulled, so a click on one that lies over a neighbour means him.
      const unit = grip.on === "body" ? grip.unit : grip.on === "end" || grip.on === "middle" ? hand.under(sheet, grab.way[0])?.unit : undefined;
      if (unit && !e.shiftKey) sheet = hand.click(grab.before, unit);
    } else if (!same(sheet.orders, grab.from.orders)) {
      past.push(grab.from.orders);
      future.length = 0;
      since = performance.now();
    }
    grab = undefined;
    // A finger leaves nothing under it, but the line below goes on telling who was touched.
    hover = e.pointerType === "mouse" ? hand.feel(sheet, at(e)) : tapped ? grip : { on: "ground" };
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
    if (!recording || !foresight) return;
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
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
  addEventListener("keydown", key, { signal });
  tell();
  let frame = requestAnimationFrame(show);

  return {
    preview(next) {
      recording = next;
      foresight = foresee(next, scenario, midway?.time);
      tell();
    },
    clearOf(words) {
      field.clearOf(words, men);
      pencil.words = words;
    },
    uncover(words) {
      pencil.words = words;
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
