import "./planner.css";
import { element } from "../app/dom.ts";
import { stands, type CreatePlanner, type Kind, type Recording, type Side, type Vec } from "../shared/types.ts";
import { foresee, type Foresight } from "./foresight.ts";
import { byUnit, givesGround, Hand, type Grip, type Orders, type Sheet } from "./gestures.ts";
import { Pencil } from "./pencil.ts";
import { called, capital, KIND } from "../shared/called.ts";
import { mounted } from "../shared/formation.ts";
import { generalsOf } from "../shared/generals.ts";
import { gliding, writing } from "../shared/keys.ts";
import { clock } from "../shared/moment.ts";
import { drawnUp } from "../view/closer.ts";
import { inksOf } from "../view/inks.ts";

/** Seconds the opening moves take when they are played over the map, and the rest before they start again. */
const LOOP = 7;
const REST = 1.6;

/** Milliseconds a finger rests before it does what the right button does. */
const REST_FINGER = 420;
/** Milliseconds after which a hand that draws has come to rest. */
const RESTS = 180;
/** A Mac makes a click with Control held a right click, but tells the page of the left button. */
const MAC = /Mac/.test(navigator.platform);
const BACKWARDS = "They hold until struck, then give ground to here.";
const CLOSER = MAC ? "Pinch or scroll" : "Turn the wheel";

const FOOT: ReadonlySet<Kind> = new Set(["heavy", "light", "spears", "skirmisher", "bowmen", "pikes"]);

/** Some of the men, as the line at the foot of the map names them. */
type Name = { side: Side; name: string; about?: string };

export const createPlanner: CreatePlanner = (host, field, scenario, plan, change, midway, foreign, news = false) => {
  host.classList.add("planner");
  const canvas = element("canvas"), hint = element("span");
  const undo = element("button", { textContent: "Undo", onclick: () => step(past, future) });
  const over = element("button", { textContent: "Start over", onclick: startOver });
  const foot = element("div", { className: "foot" }, undo, over, element("p", {}, hint));
  host.append(canvas, foot);

  const ink = canvas.getContext("2d")!;
  const hand = new Hand(scenario, 1, midway?.states);
  hand.touch = matchMedia("(pointer: coarse)").matches;
  const men = drawnUp(scenario), generals = generalsOf(scenario);
  const pencil = new Pencil(ink, field, hand, inksOf(scenario), foreign ? ["The enemy", "Your army"] : ["Your army", "The enemy"], generals, news);
  const enemy = byUnit(scenario.armies[1].plan);
  const first = byUnit(scenario.armies[0].plan);
  const unitOf = (id: string) => scenario.units.find((u) => u.id === id)!;
  let sheet: Sheet = { orders: byUnit(plan), picked: [] };
  const past: Orders[] = [];
  const future: Orders[] = [];
  let recording: Recording | undefined;
  let foresight: Foresight | undefined;
  let hover: Grip = { on: "ground" };
  /** The side whose general's star lies under the hand. */
  let starred: Side | undefined;
  let grab: { grip: Grip; before: Sheet; from: Sheet; way: Vec[]; pointer: number; joins?: boolean } | undefined;
  let resting: ReturnType<typeof setTimeout> | undefined;
  let since = performance.now();
  let told = sheet.orders;
  /** When the hand last moved while it drew, and whether it still counts as moving. */
  let moved = 0;
  let moving = false;

  /** Who acts together with this unit: name, number, kind and leader. */
  const who = (id: string): Name => {
    const orders = id in enemy ? enemy : sheet.orders;
    const together = hand.together(orders, id);
    const all = sheet.picked.includes(id) ? together.filter((one) => sheet.picked.includes(one)) : together;
    const men = Math.round(all.reduce((sum, one) => sum + unitOf(one).men, 0) * stands(scenario, unitOf(id).side));
    const name = hand.called(all);
    const kinds = new Set(all.map((one) => unitOf(one).kind)), [kind] = kinds, plain = KIND[kind];
    const arms = kinds.size === 1 ? (plain && !name.toLowerCase().includes(plain) ? plain : "men") : [...kinds].every(mounted) ? "cavalry" : [...kinds].every((k) => FOOT.has(k)) ? "infantry" : "men";
    const leader = scenario.groups?.[unitOf(id).group ?? ""]?.leader;
    const under = leader && all.includes(leader.with) && !name.includes(leader.name) ? ` under ${leader.name}` : "";
    return { side: unitOf(id).side, name, about: `${(unitOf(id).side === 0) === !foreign ? "Your" : "The enemy's"} ${men.toLocaleString("en")} ${arms}${under}` };
  };
  const when = (time: number) => `${midway ? "at" : "after"} ${clock(time)}`;
  /** The same people inside a sentence. */
  const spoken = (id: string): Name => {
    const { side, name } = who(id);
    return { side, name: called(name) };
  };
  /** Who ends their way before they get where their arrow leads. */
  const met = (id: string, after = ""): (string | Name)[] | undefined => {
    if (moving) return undefined;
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
  const lays = () => (hand.touch ? "Hold and then drag" : MAC ? "Right-drag or Control-drag" : "Right-drag");
  const words = (): (string | Name)[] => {
    if (atEdge && !grab) return [`The map ends here. ${CLOSER} to look closer, then move over it.`];
    const grip = grab?.grip ?? hover;
    // Also once he alone is picked, since a finger can't point without picking.
    if (!grab && starred !== undefined && sheet.picked.every((id) => id === generals[starred!])) return [`${scenario.armies[starred].general} rides here. If this unit breaks, ${(starred === 0) === !foreign ? "your" : "the enemy's"} army gives up once a quarter of its men have broken, not half.`];
    const many = sheet.picked.length > 1;
    if (grip.on === "front") {
      const lead = sheet.picked.map((id) => sheet.orders[id]).find((o) => hand.moves(o.unit)) ?? sheet.orders[sheet.picked[0]];
      if (!lead) return ["Pick your men first, then lay out their front."];
      if (!hand.isLong(grab!.way)) return ["Drag to lay out their front, or let go to send them here."];
      const still = (id: string) => sheet.orders[id].start === grab!.from.orders[id].start && sheet.orders[id].path === grab!.from.orders[id].path;
      if (sheet.picked.every(still)) return [hand.moves(lead.unit) ? "There is no room for this front here." : "They can't march. They must stand on your own ground."];
      const placed = lead.start !== grab!.from.orders[lead.unit].start;
      if (!midway && givesGround(lead.start, lead.path, lead.target)) return [placed ? "Their arrow leads behind them now: they hold until struck, then give ground." : BACKWARDS];
      if (placed && !midway) return ["They stand here when the battle begins."];
      if (lead.target) return ["They attack ", spoken(lead.target), "."];
      if (lead.end && lead.path.length) return met(lead.unit, " If they win, they march on.") ?? ["They march here and form this front."];
      return ["They turn and form this front."];
    }
    // Whoever is picked can attack the enemy under the hand, also where somebody else's arrow lies on him.
    if (!grab && "foe" in grip && grip.foe && !hand.touch && sheet.picked.some((id) => hand.moves(id)) && !(grip.on === "arrow" && sheet.picked.includes(grip.unit) && sheet.picked.every((id) => hand.together(sheet.orders, grip.unit).includes(id)))) {
      const foes = hand.together(hand.enemy, grip.foe);
      return [who(grip.foe), sheet.picked.some((id) => foes.includes(sheet.orders[id].target ?? "")) ? "The men you picked attack them." : "Right-click them to attack."];
    }
    if (grip.on === "ground") {
      if (!grab && grip.foe) return [who(grip.foe), "Pull an arrow onto them to attack them."];
      if (many && !grab) return [`${lays()} to lay out their front together, or drag one of them to draw their march.`];
      if (grab) return ["Drag a box round several to pick them together."];
      if (sheet.picked.length) return [`${lays()} to lay out their front. Drag them to draw their march.`];
      if (!past.length && midway) return ["Drag ", { side: 0, name: "your men" }, " to where they should go now. The rest go on as they were."];
      if (!past.length) return ["Drag ", { side: 0, name: foreign ? "the enemy's men" : "your men" }, ` to draw their march. ${hand.touch ? "Tap them, then hold and " : "Click them, then right-"}drag to lay out their front.`];
      return [`Drag a box round several to pick them together. ${hand.touch ? "Spread two fingers to look closer." : `${CLOSER} to look closer. W, A, S and D move the map.`}`];
    }
    const order = sheet.orders[grip.unit];
    if (grab && marching()) {
      if (hand.isBarred(grab.way.at(-1)!)) return ["Nobody can cross here."];
      const held = bound(grip.unit);
      if (held) return [held];
      if (!midway && givesGround(order.start, order.path, order.target)) return [BACKWARDS];
      const surprise = met(grip.unit, " If they win, they march on.");
      if (surprise) return surprise;
      if (order.target) return ["They attack ", spoken(order.target), "."];
      return [order.path.length ? "They march where you draw. Go back over the line to rub it out." : "They hold their ground."];
    }
    if (grip.on === "arrow") {
      const pull = grip.rest ? "Pull the arrow aside to bend their march." : `Pull the arrow to ${order.target ? "change" : "draw"} their march.`;
      return [who(grip.unit), ...met(grip.unit) ?? (bound(grip.unit) ? [bound(grip.unit)!] : order.target ? ["They attack ", spoken(order.target), `. ${pull}`] : [pull])];
    }
    const alone = many && sheet.picked.includes(grip.unit) && hand.together(sheet.orders, grip.unit).length > 1;
    const next = !hand.moves(grip.unit) ? (midway ? "They can't move." : `They can't march. ${lays()} to place them, and they shoot from there.`)
      : alone ? `Drag to draw their march. ${lays()} to lay out their front. ${hand.touch ? "Tap" : "Click"} again for one unit.`
      : midway ? bound(grip.unit) ?? "Drag them to where they should go now."
      : `${order.path.length ? "Drag to draw another march." : "They hold here. Drag to draw their march."} ${sheet.picked.includes(grip.unit) ? `${lays()} to lay out their front.` : ""}`;
    return [who(grip.unit), ...(met(grip.unit) ?? [next])];
  };
  const marching = () => {
    const grip = grab!.grip;
    return (grip.on === "arrow" || grip.on === "body" && hand.moves(grip.unit)) && grab!.way.length > 1;
  };
  /** While an arrow is drawn, the map shows where everyone else will be when those men could get to its end. */
  const arrival = () => {
    const { grip } = grab!;
    const unit = grip.on === "front" ? sheet.picked.find((id) => sheet.orders[id].end) : marching() && "unit" in grip ? grip.unit : undefined;
    if (!unit || !sheet.orders[unit].path.length) return foresight!.from;
    return foresight!.from + hand.marches(sheet.orders[hand.guide(hand.pieces(sheet.orders).find((p) => p.units.includes(unit))!)]);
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
  /** Whether the keys can move the map no further. */
  let atEdge = false;
  const stop = new AbortController(), { signal } = stop, way = gliding(signal);
  /** Where the map is held while the middle button pulls it along. */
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
    if (!grab && e.button === 1) {
      e.preventDefault();
      held = onPage(e);
      return canvas.setPointerCapture(e.pointerId);
    }
    if (grab || held) return;
    hand.touch = e.pointerType === "touch";
    const p = at(e);
    canvas.setPointerCapture(e.pointerId);
    if (e.button === 2 || (MAC && e.ctrlKey)) return layOut(p, e.pointerId);
    const grip = hand.feel(sheet, p);
    const before = sheet;
    const joins = (e.shiftKey || e.ctrlKey || e.metaKey) && grip.on === "body" && !sheet.picked.includes(grip.unit);
    sheet = joins ? { ...sheet, picked: [...sheet.picked, ...hand.together(sheet.orders, grip.unit)] } : hand.press(sheet, grip);
    grab = { grip, before: joins ? sheet : before, from: sheet, way: [p], pointer: e.pointerId, joins };
    if (hand.touch) resting = setTimeout(() => {
      if (grab?.way.length !== 1) return;
      sheet = grab.before;
      layOut(grab.way[0], grab.pointer);
    }, REST_FINGER);
    tell();
  };
  /** Takes hold of the front of whoever is picked. */
  const layOut = (p: Vec, pointer: number) => {
    const before = sheet;
    sheet = hand.reach(sheet, p);
    grab = { grip: { on: "front" }, before, from: sheet, way: [p], pointer };
    tell();
  };
  const move = (e: PointerEvent) => {
    if (pinching) return pinch(e);
    if (held) return zoom(held, 1, (held = onPage(e)));
    const p = at(e);
    if (!grab) {
      hover = hand.feel(sheet, p);
      starred = ([0, 1] as Side[]).find((side) => {
        const order = generals[side] && (side ? enemy : sheet.orders)[generals[side]];
        return order && Math.hypot(p.x - order.start.at.x, p.y - order.start.at.y) < 10 * hand.metres;
      });
      canvas.style.cursor = { ground: "crosshair", body: "grab", arrow: "grab", front: "crosshair" }[hover.on];
      return tell();
    }
    if (e.pointerId !== grab.pointer) return;
    const start = grab.way[0];
    if (grab.way.length === 1 && Math.hypot(p.x - start.x, p.y - start.y) < 4 * hand.metres) return;
    grab.way.push(p);
    moved = performance.now();
    moving = true;
    sheet = hand.drag(grab.from, grab.grip, grab.way);
    tell();
  };
  const lift = (e: PointerEvent) => {
    clearTimeout(resting);
    fingers.delete(e.pointerId);
    held = undefined;
    if (!fingers.size) pinching = false;
  };
  const up = (e: PointerEvent) => {
    lift(e);
    if (!grab || e.pointerId !== grab.pointer) return;
    const { grip } = grab;
    const tapped = grab.way.length === 1;
    if (tapped && grip.on === "front") sheet = hand.drag(sheet, grip, grab.way);
    if (tapped && grip.on === "body" && !grab.joins) sheet = hand.click(grab.before, grip.unit);
    if (!same(sheet.orders, grab.from.orders)) {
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
    clearTimeout(resting);
    if (!grab) return;
    sheet = grab.before;
    grab = undefined;
    tell();
  };
  function pick(picked: string[]) {
    if (grab) return;
    sheet = { ...sheet, picked };
    tell();
  }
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
    if (e.key === "Escape") return grab ? letGo() : pick([]);
    if ((!e.ctrlKey && !e.metaKey) || writing(e)) return;
    const letter = e.key.toLowerCase();
    if (letter !== "z" && letter !== "a") return;
    e.preventDefault();
    if (letter === "a") pick(Object.keys(sheet.orders));
    else if (e.shiftKey) step(future, past);
    else step(past, future);
  };

  let shown = performance.now();
  /** Moves the map with the keys, and whatever is in the hand goes on over it. */
  const glide = (seconds: number) => {
    const by = way(seconds);
    if (!by.x && !by.y) {
      if (atEdge) (atEdge = false, tell());
      return;
    }
    const before = field.toGround({ x: 0, y: 0 });
    zoom({ x: 0, y: 0 }, 1, by);
    const after = field.toGround({ x: 0, y: 0 }), stuck = seconds > 0 && Math.hypot(after.x - before.x, after.y - before.y) < 0.01 * hand.metres;
    if (stuck !== atEdge) (atEdge = stuck, tell());
  };

  const show = (now: number) => {
    frame = requestAnimationFrame(show);
    glide((now - shown) / 1000);
    shown = now;
    if (sheet.orders !== told) {
      told = sheet.orders;
      change(Object.values(told));
    }
    if (!recording || !foresight) return;
    if (moving && (!grab || now - moved > RESTS)) {
      moving = false;
      tell();
    }
    const [wide, high] = [canvas.clientWidth, canvas.clientHeight].map((n) => Math.round(n * devicePixelRatio));
    if (canvas.width !== wide || canvas.height !== high) Object.assign(canvas, { width: wide, height: high });
    measure();
    // Names keep clear of the advice as it is while nothing is in hand: its length changes with whatever is pointed at.
    if (!grab && !sheet.picked.length && hover.on === "ground" && !hover.foe && starred === undefined) {
      const { left: l, right: r, top: t, bottom: b } = hint.getBoundingClientRect();
      pencil.advice = { l: l + 6, r: r - 6, t: t + 4, b };
    }
    ink.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ink.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    pencil.draw({
      sheet, hover, held: grab?.grip, recording, foresight,
      shown: grab ? Math.min(1, Math.max(0, now - moved - RESTS) / 250) : 1, first: midway && first,
      front: grab?.grip.on === "front" && sheet.picked.length ? [grab.way[0], grab.way.at(-1)!] : undefined,
      box: grab?.grip.on === "ground" && grab.way.length > 1 ? [grab.way[0], grab.way.at(-1)!] : undefined,
      seconds: grab ? arrival() : Math.min(1, (((now - since) / 1000) % (LOOP + REST)) / LOOP) * (foresight.until - foresight.from) + foresight.from,
    });
  };

  canvas.addEventListener("pointerdown", down, { signal });
  canvas.addEventListener("pointermove", move, { signal });
  canvas.addEventListener("pointerup", up, { signal });
  canvas.addEventListener("pointercancel", (e) => (lift(e), letGo()), { signal });
  canvas.addEventListener("wheel", wheel, { signal, passive: false });
  // A right drag may end over the words or a button, and no menu belongs there either.
  addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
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
      clearTimeout(resting);
      cancelAnimationFrame(frame);
      canvas.remove();
      foot.remove();
    },
  };
};

const same = (a: Orders, b: Orders) => a === b || JSON.stringify(a) === JSON.stringify(b);
