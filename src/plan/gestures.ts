import { KINDS, PACE, RULES } from "../rules/kinds.ts";
import { waysOf, type Ways } from "../rules/ways.ts";
import { layout, widths } from "../shared/formation.ts";
import type { Move } from "./foresight.ts";
import { type Order, type Scenario, type Unit, type UnitState, type Vec, type Zone, zoneOf } from "../shared/types.ts";
import {
  across, add, angleOf, apart, clearOf, dot, heading, inside, isBarred, minus, nearestOn, outside, parting, point, rightOf, steady, trace, turn, wrap,
  type Barred, type Block,
} from "./geometry.ts";

export type Orders = Readonly<Record<string, Order>>;

/** What the hand has hold of. Everything a player can do is one of these. */
export type Grip =
  | { on: "body"; unit: string }
  /** The arrow by its head, or by its middle: then `rest` stays and the line is bent between the two. `foe` is the enemy it lies on there. */
  | { on: "arrow"; unit: string; kept: Vec[]; rest?: Vec[]; foe?: string }
  /** The front of whoever is picked, laid out from where the hand began to where it is. */
  | { on: "front" }
  | { on: "ground"; foe?: string };

export type Sheet = { orders: Orders; picked: string[] };
/** Units that act as one: a wing, a line, or a unit that was taken out. They share one arrow. */
export type Piece = { units: string[]; places: Vec[]; frame: Block; path: Vec[]; target?: string };

/** Metres between men who still belong to one body. */
const CLOSE = 45;
/** Within four degrees counts as straight. */
const STRAIGHT = Math.PI / 45;

/** How much longer than the straight way an arrow has to be to count as bent, which the rules read the same way, and to wheel a line all the way. */
const [BENT, WHEELS] = [RULES.straight, 1.2];

/** How many times longer than the straight way they go to get round something. Further off, they stop before it. */
const DETOUR = 2.5;
/** Metres from the edge of the field within which an arrow leads off it. */
const OFF = RULES.edge + 1;
/** Metres from ground nobody can stand on within which dry ground on the field is looked for. */
const SHORE = 200;

/** Metres one line may stand before another and still be level with it. */
const LEVEL = 3;

/** Reach and slack are in screen pixels, so that they feel the same on every screen. */
export class Hand {
  /** How many metres a screen pixel covers. */
  metres: number;
  /** A finger needs more room than a mouse. */
  touch = false;
  private readonly units: Map<string, Unit>;
  private readonly groups: Scenario["groups"];
  private readonly field: Zone;
  /** The field without its edge, which means marching off, and whether the hand itself has gone to that edge. */
  private readonly inner: Zone;
  private leaves = false;
  /** Where each of ours may set up. */
  private readonly homes: Map<string, Zone>;
  readonly enemy: Orders;
  /** Rivers, and whatever else no foot can cross. */
  private readonly barred: Barred;
  private readonly ways: Ways | null;
  /** In the middle of a battle: how everyone stands. Nobody can be placed any more, only sent, turned and widened. */
  private readonly now?: Map<string, UnitState>;
  /** A front drawn from left to right on the page faces up, or down when that is where the enemy is. */
  private readonly down: boolean;
  constructor(scenario: Scenario, metres: number, midway?: UnitState[]) {
    this.metres = metres;
    this.now = midway && new Map(scenario.units.map((u, i) => [u.id, midway[i]]));
    this.units = new Map(scenario.units.map((u) => [u.id, u]));
    this.groups = scenario.groups;
    this.field = { min: point(0, 0), max: point(scenario.ground.width, scenario.ground.height) };
    this.inner = { min: point(OFF, OFF), max: point(scenario.ground.width - OFF, scenario.ground.height - OFF) };
    this.homes = new Map(scenario.units.map((u) => [u.id, midway ? this.field : zoneOf(scenario, u)]));
    this.barred = { outlines: scenario.ground.areas.filter((a) => PACE[a.kind].foot === 0).map((a) => a.outline), margin: 2 };
    this.ways = waysOf(scenario.ground, false);
    this.enemy = byUnit(scenario.armies[1].plan);
    const looks = scenario.armies.flatMap(({ plan }, side) => plan.map(({ start }) => ({ ...heading(start.facing), much: side ? -start.width : start.width })))
      .reduce((sum, way) => add(sum, way, way.much), point(0, 0));
    this.down = looks.y < -0.35 * Math.hypot(looks.x, looks.y);
  }

  block(order: Order): Block {
    return { ...order.start, depth: layout(this.units.get(order.unit)!, order.start.width).depth };
  }

  get enemies() {
    return this.pieces(this.enemy);
  }

  foe(id: string) {
    return this.block(this.enemy[id]);
  }

  /** What units that act together are called: by their wing, as the film and the ending do, unless one was taken out of it. */
  called(units: string[]): string {
    const { name, group } = this.units.get(units[0])!, one = units.length === 1 && [...this.units.values()].filter((u) => u.group === group).length > 1;
    return group && !one ? this.groups?.[group]?.name ?? name : name;
  }

  /** The name of the line a unit was drawn up in. */
  named(id: string): string {
    const { name, group } = this.units.get(id)!;
    return (group && this.groups?.[group]?.name) || name;
  }

  home(id: string): Zone {
    return this.homes.get(id)!;
  }

  /** Engines stay where they are put: they take no arrow. */
  moves(id: string): boolean {
    return KINDS[this.units.get(id)!.kind].speed > 0;
  }

  /** Whoever stands nearest the middle of a piece. */
  guide({ units, frame, places }: Piece) {
    const off = (id: string) => apart(places[units.indexOf(id)], frame.at) + (this.moves(id) ? 0 : 1e6);
    return units.reduce((a, b) => (off(b) < off(a) ? b : a));
  }

  /**
   * How much of its arrow a piece walks, in metres, when someone it was not sent against ends its way first. `move` is what the
   * unit nearest its middle will do.
   */
  walked(piece: Piece, order: Order, move: Move): number | undefined {
    const { frame, path } = piece;
    if (!move.foe || !path.length || this.givesGround(piece)) return undefined;
    const aimed = order.target && this.together(this.enemy, order.target).includes(move.foe.id);
    const line = [frame.at, ...path];
    const end = move.track.at(-1)!;
    let [far, best, gone] = [0, Infinity, 0];
    for (let i = 1; i < line.length; i++) {
      const spot = nearestOn(end, line[i - 1], line[i]);
      if (apart(spot, end) < best) [best, gone] = [apart(spot, end), far + apart(spot, line[i - 1])];
      far += apart(line[i - 1], line[i]);
    }
    return aimed || far - gone < 40 * this.metres ? undefined : gone;
  }

  /** The seconds a unit walks along its arrow when nothing stops it. */
  marches({ unit, start, path }: Order): number {
    return path.reduce((sum, p, i) => sum + apart(p, path[i - 1] ?? start.at), 0) / (KINDS[this.units.get(unit)!.kind].speed || 1);
  }

  /** Where a unit stands at the end of its arrow, if it is known. */
  arrived({ unit, start, path, target, end = givesGround(start, path, target) ? start : undefined }: Order): Block | undefined {
    return end && path.length ? this.block({ unit, start: { ...end, at: path.at(-1)! }, path: [] }) : undefined;
  }

  /** How far from its body a unit that holds its ground reaches out, by blade or by missile. */
  ring(order: Order): number {
    const { ring, missile } = KINDS[this.units.get(order.unit)!.kind];
    return ring || (missile?.range ?? 0);
  }

  isFighting(unit: string) {
    return this.now?.get(unit)?.doing === "fight";
  }

  /** Whether a piece will give ground step by step along its arrow. In the middle of a battle only those who are fighting do. */
  givesGround({ units, frame, path, target }: Pick<Piece, "units" | "frame" | "path" | "target">) {
    return givesGround(frame, path, target) && (!this.now || units.some((id) => this.isFighting(id)));
  }

  /** The nearest place where men can stand, on the field, though the nearest edge of the water may lie beyond it. */
  private readonly land = (p: Vec) => {
    const dry = clearOf(p, this.barred) ?? p;
    if (!apart(dry, held(dry, this.field))) return dry;
    for (let far = OFF; far < SHORE; far += OFF) for (let k = 0; k < 16; k++) {
      const by = add(p, turn(point(far, 0), (k * Math.PI) / 8));
      if (!this.isBarred(by) && !apart(by, held(by, this.field))) return by;
    }
    return p;
  };
  isBarred(p: Vec) {
    return isBarred(p, this.barred);
  }

  private limits(id: string) {
    return widths(this.units.get(id)!);
  }

  /** Everyone who acts with this unit, itself included. */
  together(orders: Orders, unit: string): string[] {
    const name = this.groupOf(orders[unit]);
    return Object.keys(orders).filter((id) => this.groupOf(orders[id]) === name);
  }

  private groupOf(order: Order) {
    return order.group ?? this.units.get(order.unit)!.group ?? order.unit;
  }

  private readonly known = new WeakMap<Orders, Piece[]>();
  pieces(orders: Orders): Piece[] {
    let found = this.known.get(orders);
    if (!found) {
      const groups = new Map<string, Order[]>();
      for (const o of Object.values(orders)) groups.set(this.groupOf(o), [...(groups.get(this.groupOf(o)) ?? []), o]);
      found = [...groups.values()].map((all) => this.piece(all));
      this.known.set(orders, found);
    }
    return found;
  }

  piece(all: Order[]): Piece {
    const frame = this.frame(all);
    const able = all.some((o) => this.moves(o.unit)) ? all.filter((o) => this.moves(o.unit)) : all;
    // Units that stand far apart have nobody in their middle, so their arrow starts from one of them.
    if (all.reduce((sum, o) => sum + o.start.width, 0) < frame.width * 0.35) {
      const [{ path, target }] = able;
      return { units: all.map((o) => o.unit), places: all.map((o) => o.start.at), frame: this.block(able[0]), path, ...(target && { target }) };
    }
    // Whoever stands nearest the middle, and the first when two stand as near.
    const near = able.reduce((a, b) => (apart(b.start.at, frame.at) < apart(a.start.at, frame.at) - 1 ? b : a));
    const steps = able[0].path.length, straight = able.filter((o) => o.path.length === 1);
    const path = able.every((o) => o.path.length === steps)
      ? all[0].path.map((_, i) => middle(able.map((o) => o.path[i])))
      // Some stand while others go on, so the arrow is that of those who go, or someone had to go round something, and it is his who stands in the middle.
      : near.path.length === 1 ? [middle(straight.map((o) => o.path[0]))] : near.path;
    const target = able.find((o) => o.target)?.target;
    return { units: all.map((o) => o.unit), places: all.map((o) => o.start.at), frame, path, ...(target && { target }) };
  }

  private pieceOf(orders: Orders, unit: string) {
    return this.pieces(orders).find((p) => p.units.includes(unit))!;
  }

  /** Where a piece's arrow ends; one without orders shows a short one, waiting to be pulled. */
  tip({ frame, path }: Piece): Vec {
    return path.at(-1) ?? add(frame.at, heading(frame.facing), frame.depth / 2 + 24 * this.metres);
  }

  /** One frame round several units. */
  private frame(orders: Order[], towards?: number): Block {
    const blocks = orders.map((o) => this.block(o));
    const sum = blocks.reduce((all, b) => add(all, heading(b.facing)), point(0, 0));
    const facing = towards ?? (blocks.length === 1 || Math.hypot(sum.x, sum.y) < 1e-6 ? blocks[0].facing : angleOf(sum));
    const [ahead, right] = [heading(facing), rightOf(facing)];
    const span = (axis: Vec) => {
      const reach = blocks.map((b) => [dot(b.at, axis),
        (Math.abs(dot(axis, heading(b.facing))) * b.depth + Math.abs(dot(axis, rightOf(b.facing))) * b.width) / 2] as const);
      return [Math.min(...reach.map(([c, h]) => c - h)), Math.max(...reach.map(([c, h]) => c + h))] as const;
    };
    const [back, front] = span(ahead);
    const [l, r] = span(right);
    const at = add(add(point(0, 0), ahead, (back + front) / 2), right, (l + r) / 2);
    return { at, facing, width: r - l, depth: front - back };
  }

  /** Whose body lies under the hand, and how far off it is. */
  under({ orders }: Sheet, p: Vec): { unit: string; off: number } | undefined {
    // Small units can be grabbed a little outside, up to a mark of 28 pixels, or 44 for a finger. The nearest one wins.
    const room = (this.touch ? 22 : 14) * this.metres;
    return Object.values(orders).map((order) => {
      const block = this.block(order);
      const grown = { ...block, width: Math.max(block.width + 10 * this.metres, room * 2), depth: Math.max(block.depth + 10 * this.metres, room * 2) };
      return { unit: order.unit, off: outside(p, block), centre: apart(p, block.at), near: inside(p, grown) };
    }).filter((u) => u.near).sort((a, b) => a.off - b.off || a.centre - b.centre)[0];
  }

  /** What lies under the hand, smallest things first. */
  feel(sheet: Sheet, p: Vec): Grip {
    const near = (this.touch ? 26 : 14) * this.metres;
    const pieces = this.pieces(sheet.orders);
    const chosen = (piece: Piece) => piece.units.some((id) => sheet.picked.includes(id));
    const spots: { grip: Grip; off: number; of: Piece }[] = [];
    for (const piece of pieces) if (piece.units.some((id) => this.moves(id)))
      spots.push({ grip: { on: "arrow", unit: piece.units[0], kept: [piece.frame.at, ...piece.path] }, off: apart(p, this.tip(piece)), of: piece });
    // Where arrows end together, as those of a marching column do, the hand takes that of whoever is picked.
    const rank = ({ of, off }: { of: Piece; off: number }) => (!chosen(of) ? off + near / 2 : off);
    const spot = spots.sort((a, b) => rank(a) - rank(b))[0];
    const body = this.under(sheet, p);
    // On the unit itself an arrow must be right under the hand to come before it.
    // The head of somebody else's arrow does not come before the man it lies on.
    const covered = body?.off === 0 && spot && !chosen(spot.of) && !spot.of.units.includes(body.unit);
    const foe = this.enemyAt(p)?.[0].unit, on = foe && { foe };
    if (spot && !covered && spot.off <= (body?.off === 0 ? Math.min(near, 8 * this.metres) : near)) return { ...spot.grip, ...on };
    if (body) return { on: "body", unit: body.unit };

    let best: Grip = { on: "ground", ...on };
    let least = near * 0.7;
    for (const piece of [...pieces].sort((a, b) => Number(chosen(b)) - Number(chosen(a)))) {
      const { units, frame, path } = piece;
      const line = [frame.at, ...path];
      for (let i = 1; i < line.length; i++) {
        const spotOn = nearestOn(p, line[i - 1], line[i]);
        if (apart(p, spotOn) >= least) continue;
        least = apart(p, spotOn);
        // Corners close by go with the hand, so that a bend stays a bend and does not become a spike.
        const loose = (q: Vec) => apart(q, spotOn) < 40 * this.metres;
        const [kept, rest] = [line.slice(0, i), line.slice(i)];
        while (kept.length > 1 && loose(kept.at(-1)!)) kept.pop();
        while (rest.length > 1 && loose(rest[0])) rest.shift();
        // Near its head the whole arrow is meant, not a bend.
        best = apart(line.at(-1)!, spotOn) < 40 * this.metres
          ? { on: "arrow", unit: units[0], kept: line.slice(0, -1), ...on } : { on: "arrow", unit: units[0], kept, rest, ...on };
      }
    }
    return best;
  }

  /** What the other button takes hold of: the front of whoever is picked, or of whoever stands there when nobody is. */
  reach(sheet: Sheet, p: Vec): Sheet {
    const unit = sheet.picked.length ? undefined : this.under(sheet, p)?.unit;
    return unit ? this.press(sheet, { on: "body", unit }) : sheet;
  }

  /** Pressing someone who is not among those picked picks everyone who acts with him. */
  press({ orders, picked }: Sheet, grip: Grip): Sheet {
    if (grip.on === "front") return { orders, picked };
    if (grip.on === "ground") return { orders, picked: [] };
    return { orders, picked: picked.includes(grip.unit) ? picked : this.together(orders, grip.unit) };
  }

  /** A click without a drag: the first picks the whole line, the next takes out the one unit, the next goes back. */
  click({ orders, picked }: Sheet, unit: string): Sheet {
    const alone = picked.includes(unit) && picked.length > 1;
    return { orders, picked: alone ? [unit] : this.together(orders, unit) };
  }

  /** The whole gesture so far, from the sheet as it was at the press. The first point of `way` is the press itself. */
  drag(sheet: Sheet, grip: Grip, way: Vec[]): Sheet {
    const hand = way.map((p) => held(p, this.field));
    this.leaves = apart(hand.at(-1)!, held(hand.at(-1)!, this.inner)) > 0;
    if (grip.on === "ground") return { ...sheet, picked: this.boxed(sheet.orders, hand[0], hand.at(-1)!) };
    if (!sheet.picked.length) return sheet;
    const own = this.takenOut(sheet);
    switch (grip.on) {
      case "front": return { ...own, orders: this.isLong(hand) ? this.form(own, hand) : this.go(own, hand[0]) };
      case "arrow": return { ...own, orders: this.send(own, grip.unit, grip.kept, grip.rest ? hand.slice(-1) : hand.slice(1), grip.rest) };
      case "body": return { ...own, orders: this.lead(own, grip.unit, hand) };
    }
  }

  /** Whoever is picked without the rest of his line is a piece of his own from now on. */
  private takenOut({ orders, picked }: Sheet): Sheet {
    const next: Record<string, Order> = { ...orders };
    for (const { units } of this.pieces(orders)) {
      const part = units.filter((id) => picked.includes(id));
      if (part.length && part.length < units.length) for (const id of part) next[id] = { ...orders[id], group: part.join("+") };
    }
    return { orders: next, picked };
  }

  private boxed(orders: Orders, a: Vec, b: Vec) {
    const [l, r, d, u] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)];
    return Object.keys(orders).filter((id) => {
      const { x, y } = orders[id].start.at;
      return x >= l && x <= r && y >= d && y <= u;
    });
  }

  /** Whether a hand has drawn a front, and not only trembled in a click. */
  isLong(way: Vec[]) {
    return apart(way[0], way.at(-1)!) >= (this.touch ? 24 : 14) * this.metres;
  }

  /** The way a front faces that is drawn from one place to another. Nearly square counts as square. */
  facing(from: Vec, to: Vec): number {
    const square = Math.PI / 2, facing = angleOf(minus(to, from)) + (this.down ? -square : square);
    const near = Math.round(facing / square) * square;
    return wrap(Math.abs(wrap(facing - near)) < STRAIGHT ? near : facing);
  }

  /**
   * Whoever is taken goes where the hand goes, and the others keep their places beside him, so the arrow runs beside the hand
   * when that is not in the middle. Led onto an enemy, the middle goes at him.
   */
  private lead(sheet: Sheet, unit: string, hand: Vec[]): Orders {
    const { frame } = this.pieceOf(sheet.orders, unit);
    const aside = minus(frame.at, hand[0]);
    // A click by an unsteady hand strikes out no orders.
    if (hand.every((p) => this.isHome(frame, add(p, aside)))) return sheet.orders;
    const gone = hand.map((p) => apart(p, hand[0]));
    const far = Math.max(...gone), attacks = !!this.enemyAt(hand.at(-1)!);
    return this.send(sheet, unit, [frame.at], hand.slice(1).map((p, i) => add(p, aside, attacks ? 1 - Math.min(1, gone[i + 1] / far) : 1)));
  }

  /** Sends everyone picked to a place as they stand. On our own ground they are set down there. */
  private go(sheet: Sheet, to: Vec): Orders {
    const { orders, picked } = sheet;
    const frame = this.frame(picked.map((id) => orders[id]));
    const by = minus(to, frame.at);
    if (this.isHome(frame, to)) return orders;
    const attacks = !!this.enemyAt(to);
    if (!attacks && this.isOurs(picked, to)) {
      const placed = this.settle(sheet, this.beside(sheet, by));
      return placed && this.stands(placed, picked, orders) ? this.reached(this.onward(orders, placed, picked), picked) : orders;
    }
    const lead = picked.find((id) => this.moves(id));
    if (!lead) return orders;
    const { at } = this.pieceOf(orders, lead).frame;
    return this.send(sheet, lead, [at], [attacks ? to : add(at, by)]);
  }

  /** Whether they may all set up about here, so that a front laid here is no march. */
  private isOurs(ids: string[], p: Vec) {
    return !this.now && ids.every((id) => apart(p, held(p, this.home(id))) <= 22 * this.metres);
  }

  /**
   * Lays out the front of everyone picked. On our own ground they stand there at once. Elsewhere they march there and form
   * it when they arrive, by the way already drawn if that led there.
   */
  private form(sheet: Sheet, hand: Vec[]): Orders {
    const { orders, picked } = sheet;
    const back = Math.ceil(hand.length / 40);
    for (let i = hand.length - 1; i > 0 && this.isLong([hand[0], hand[i]]); i -= back) {
      if (!this.isOurs(picked, add(hand[0], minus(hand[i], hand[0]), 0.5))) return this.march(sheet, hand[0], hand[i]);
      const places = this.abreast(orders, picked, hand[0], hand[i]);
      const next = { ...orders, ...Object.fromEntries(picked.map((id) => [id, { ...orders[id], start: places.get(id)! }])) };
      const placed = this.settle({ orders: next, picked }, point(0, 0)) ?? this.squeeze(orders, next, picked);
      if (placed && this.stands(placed, picked, orders)) return this.reached(this.onward(orders, placed, picked), picked);
    }
    return orders;
  }

  /** Where a front has no room as it was drawn, everyone finds his own place in it, those in front first. */
  private squeeze(orders: Orders, next: Orders, picked: string[]): Orders | undefined {
    const rest = Object.fromEntries(Object.entries(orders).filter(([id]) => !picked.includes(id)));
    const ahead = heading(this.frame(picked.map((id) => next[id])).facing);
    let placed: Orders | undefined = rest;
    for (const id of picked.toSorted((a, b) => dot(minus(next[b].start.at, next[a].start.at), ahead))) {
      placed = placed && this.settle({ orders: { ...placed, [id]: next[id] }, picked: [id] }, point(0, 0));
    }
    // In the order they had, which plans are kept in.
    return placed && Object.fromEntries(Object.keys(orders).map((id) => [id, placed[id]]));
  }

  private march({ orders, picked }: Sheet, from: Vec, to: Vec): Orders {
    const going = picked.filter((id) => this.moves(id));
    if (!going.length) return orders;
    const places = this.abreast(orders, going, from, to);
    const next: Record<string, Order> = { ...orders };
    for (const { units, path } of this.pieces(orders)) {
      const own = units.filter((id) => going.includes(id));
      if (!own.length) continue;
      const laid = this.frame(own.map((id) => ({ ...orders[id], start: places.get(id)! })));
      const led = path.length > 1 && inside(path.at(-1)!, laid, 40 * this.metres);
      for (const id of own) {
        const { unit, start, group, path: old } = orders[id];
        const { at, facing, width } = places.get(id)!;
        const order: Order = { unit, start, path: [], ...(group && { group }) };
        const to = this.land(held(at, this.leaves ? this.field : this.inner));
        const line = [...(led ? old.slice(0, -1) : []), to];
        // Whoever is under way in a battle turns and widens where he stands when his place is there.
        if (this.now && !led && apart(start.at, to) < 3) {
          next[id] = { ...order, start: { at: start.at, facing, width } };
          continue;
        }
        const foe = KINDS[this.units.get(id)!.kind].attack > 0 ? this.enemyAt(to) : undefined;
        next[id] = { ...order, path: this.isOpen([start.at, ...line]) ? line : this.draw([start.at], line), ...(foe ? { target: nearest(to, foe).unit } : { end: { facing, width } }) };
      }
    }
    return next;
  }

  /**
   * The frame of men who stand close together but look different ways, as a hollow square does, and nothing for a line. Its
   * front is where most of them look, and the first of them when as many look elsewhere. Men in a fight look at their enemy,
   * which makes no such body of them.
   */
  private shape(orders: Orders, ids: string[]): Block | undefined {
    const blocks = ids.map((id) => this.block(orders[id]));
    const off = (a: Block, b: Block) => Math.abs(wrap(a.facing - b.facing));
    const much = blocks.map((b) => blocks.reduce((sum, o) => sum + (off(b, o) < Math.PI / 12 ? o.width : 0), 0));
    const front = blocks[much.findIndex((n) => n > Math.max(...much) - 1)];
    if (blocks.every((b) => off(b, front) < Math.PI / 4) || ids.some((id) => this.isFighting(id))) return undefined;
    const wide = blocks.map((b) => ({ ...b, width: b.width + CLOSE, depth: b.depth + CLOSE }));
    const near = new Set([wide[0]]);
    for (const a of near) for (const b of wide) if (!near.has(b) && parting(a, b)) near.add(b);
    return near.size === wide.length ? this.frame(ids.map((id) => orders[id]), front.facing) : undefined;
  }

  /** The same body with its front laid elsewhere. It grows or shrinks as a whole, as far as nobody comes to stand on another. */
  private turned(orders: Orders, ids: string[], frame: Block, from: Vec, to: Vec): Map<string, Order["start"]> {
    const facing = this.facing(from, to), by = wrap(facing - frame.facing);
    const at = (size: number) => {
      const middle = add(add(from, rightOf(facing), ((this.down ? -1 : 1) * frame.width * size) / 2), heading(facing), (-frame.depth * size) / 2);
      return new Map(ids.map((id) => {
        const { start } = orders[id];
        return [id, { at: add(middle, turn(minus(start.at, frame.at), by), size), facing: wrap(start.facing + by), width: start.width * size }];
      }));
    };
    const limits = ids.map((id) => ({ min: this.limits(id).min / orders[id].start.width, max: this.limits(id).max / orders[id].start.width }));
    const wanted = Math.min(...limits.map((l) => l.max), Math.max(apart(from, to) / frame.width, ...limits.map((l) => l.min)));
    const presses = (a: Block, b: Block) => {
      const off = parting(a, b);
      return off ? Math.hypot(off.x, off.y) : 0;
    };
    const fits = (places: Map<string, Order["start"]>) => {
      const now = ids.map((id) => this.block({ ...orders[id], start: places.get(id)! })), before = ids.map((id) => this.block(orders[id]));
      return now.every((a, i) => now.slice(0, i).every((b, k) => presses(a, b) <= presses(before[i], before[k]) + 1));
    };
    for (let step = 0; step < 10; step++) {
      const places = at(wanted + ((1 - wanted) * step) / 10);
      if (fits(places)) return places;
    }
    return at(1);
  }

  /**
   * Where everyone stands when their front runs from one place towards another. They keep their order from left to right and
   * their lines behind each other. Lines that were picked together come up beside each other.
   */
  private abreast(orders: Orders, ids: string[], from: Vec, to: Vec): Map<string, Order["start"]> {
    const shape = this.shape(orders, ids);
    if (shape) return this.turned(orders, ids, shape, from, to);
    const all = this.frame(ids.map((id) => orders[id]));
    const facing = this.facing(from, to);
    const [ahead, right] = [heading(facing), rightOf(facing)];

    const parts = this.pieces(orders).map(({ units }) => units.filter((id) => ids.includes(id))).filter((own) => own.length).map((own) => {
      const frame = this.frame(own.map((id) => orders[id])), off = minus(frame.at, all.at);
      const across = dot(off, rightOf(all.facing));
      return { own, frame, front: dot(off, heading(all.facing)) + frame.depth / 2, left: across - frame.width / 2, right: across + frame.width / 2, shift: 0 };
    });
    type Part = (typeof parts)[number];
    // Lines that stand behind each other keep to one column, and the columns stand side by side.
    const columns: { left: number; right: number; parts: Part[] }[] = [];
    for (const part of parts.toSorted((a, b) => b.right - b.left - (a.right - a.left))) {
      const column = columns.find((c) => Math.min(c.right, part.right) - Math.max(c.left, part.left) > (part.right - part.left) / 4);
      if (!column) columns.push({ left: part.left, right: part.right, parts: [part] });
      else {
        column.parts.push(part);
        [column.left, column.right] = [Math.min(column.left, part.left), Math.max(column.right, part.right)];
      }
    }
    let edge = -Infinity;
    for (const { left, right, parts } of columns.sort((a, b) => a.left + a.right - b.left - b.right)) {
      const shift = Math.max(0, edge - left);
      for (const part of parts) part.shift = shift;
      edge = right + shift + 1;
    }

    const men = parts.flatMap((part) => part.own.map((id) => {
      const block = this.block(orders[id]), off = minus(block.at, part.frame.at);
      return { id, part, width: block.width, across: (part.left + part.right) / 2 + part.shift + dot(off, rightOf(part.frame.facing)), depth: block.depth,
        behind: part.frame.depth / 2 - dot(off, heading(part.frame.facing)) - block.depth / 2, turned: wrap(orders[id].start.facing - part.frame.facing) };
    }));
    // Men and the gaps between them grow alike, until men can stand no closer: then the gaps close.
    const taken: [number, number][] = [];
    for (const [l, r] of men.map((m): [number, number] => [m.across - m.width / 2, m.across + m.width / 2]).sort((a, b) => a[0] - b[0])) {
      const last = taken.at(-1);
      if (last && l <= last[1]) last[1] = Math.max(last[1], r); else taken.push([l, r]);
    }
    const covered = taken.reduce((sum, [l, r]) => sum + r - l, 0), gaps = taken.at(-1)![1] - taken[0][0] - covered;
    const wanted = apart(from, to), each = wanted / (covered + gaps);
    const wider = Math.min(...ids.map((id) => this.limits(id).max / orders[id].start.width), Math.max(each, ...ids.map((id) => this.limits(id).min / orders[id].start.width)));
    const looser = wider <= each || !gaps ? wider : Math.max((wanted - wider * covered) / gaps, Math.min(1, (3 * (taken.length - 1)) / gaps));
    const along = (x: number) => taken.reduce((sum, [l, r], i) => sum + wider * (Math.min(r, Math.max(l, x)) - l) + (i ? looser * (Math.min(l, Math.max(taken[i - 1][1], x)) - taken[i - 1][1]) : 0), 0);

    // The front begins where the hand did, which is its right end when it faces down.
    const begin = this.down ? along(Infinity) : 0;
    const width = (id: string) => orders[id].start.width * wider;
    const deep = (id: string) => layout(this.units.get(id)!, width(id)).depth;
    // A bow grows with its line. Whoever stands behind another keeps his distance from him, for narrower units are deeper.
    const backs = new Map<string, number>();
    for (const m of men.toSorted((a, b) => a.behind - b.behind)) {
      const before = men.filter((o) => o.part === m.part && backs.has(o.id) && o.behind + o.depth / 2 < m.behind && Math.abs(o.across - m.across) < (o.width + m.width) / 2 - 0.5);
      backs.set(m.id, before.length ? Math.max(...before.map((o) => backs.get(o.id)! + deep(o.id) + m.behind - o.behind - o.depth)) : m.behind * wider);
    }
    const fronts = new Map<Part, number>();
    const placed: { part: Part; back: number }[] = [];
    /** How far back a line has to stand, to be clear of those it stands behind. From the nearest of them it keeps its distance. */
    const clear = (part: Part) => {
      const before = placed.filter((o) => Math.min(o.part.right + o.part.shift, part.right + part.shift) - Math.max(o.part.left + o.part.shift, part.left + part.shift) > 1);
      const gaps = before.map((o) => o.part.front - o.part.frame.depth - part.front), nearest = Math.min(...gaps);
      return Math.max(0, ...before.map((o, i) => o.back + (gaps[i] === nearest ? Math.max(3, nearest) : 3)));
    };
    const waiting = parts.toSorted((a, b) => b.front - a.front);
    while (waiting.length) {
      // Lines that stood level stay level.
      const rank = waiting.splice(0, waiting.filter((part) => waiting[0].front - part.front < LEVEL).length);
      const front = Math.max(...rank.map(clear));
      for (const part of rank) fronts.set(part, front);
      placed.push(...rank.map((part) => ({ part, back: front + Math.max(...men.filter((m) => m.part === part).map((m) => backs.get(m.id)! + deep(m.id))) })));
    }
    return new Map(men.map((m) => {
      const back = fronts.get(m.part)! + backs.get(m.id)! + deep(m.id) / 2;
      return [m.id, { at: add(add(from, right, along(m.across) - begin), ahead, -back), facing: wrap(facing + m.turned), width: width(m.id) }];
    }));
  }

  /** Whether everyone picked stands on our ground, and on nobody he did not stand on before. */
  private stands(orders: Orders, picked: string[], before: Orders): boolean {
    const presses = (all: Orders, a: string, b: string) => {
      const off = parting(this.block(all[a]), this.block(all[b]));
      return off ? Math.hypot(off.x, off.y) : 0;
    };
    return !!this.now || picked.every((a, i) => {
      const { at } = orders[a].start;
      return apart(at, held(at, this.home(a))) < 0.1 && !this.isBarred(at)
        && picked.slice(0, i).every((b) => presses(orders, a, b) < Math.max(1.5, presses(before, a, b) + 0.1));
    });
  }

  /** Leads arrows round whatever has come between a unit and its first step. */
  private reached(orders: Orders, picked: string[]): Orders {
    const next: Record<string, Order> = { ...orders };
    for (const id of picked) {
      const { start, path, target } = orders[id];
      const { at } = start;
      if (!path.length || this.isOpen([at, path[0]])) continue;
      const round = this.draw([at], path.slice(0, 1));
      const same = givesGround(start, round, target) === givesGround(start, path, target);
      if (round.length && same && apart(round.at(-1)!, path[0]) < 12 * this.metres) next[id] = { ...orders[id], path: [...round, ...path.slice(1)] };
    }
    return next;
  }

  /** The line a hand draws, without its shake and round whatever nobody can cross. */
  private draw(from: Vec[], way: Vec[]): Vec[] {
    const [step, slack] = [6 * this.metres, 4 * this.metres];
    const drawn = steady(trace(from, way, step), slack);
    if (this.isOpen(drawn) && !this.isBarred(drawn.at(-1)!)) return drawn.slice(1);
    // A stroke through something nobody can cross means the ground beyond it, so the arrow takes the shortest way round.
    const round = [drawn[0]];
    for (const p of drawn.slice(1)) {
      const at = round.at(-1)!;
      if (this.isBarred(p) && p !== drawn.at(-1)) continue;
      const leg = this.isBarred(p) ? [] : this.isOpen([at, p]) ? [p] : this.round(at, p);
      if (!leg.length) return steady(trace(from, way, step, this.barred), slack, this.barred).slice(1);
      round.push(...leg);
    }
    return length(round) <= DETOUR * length(drawn) ? steady(round, slack, this.barred).slice(1) : steady(trace(from, way, step, this.barred), slack, this.barred).slice(1);
  }

  /** The way of a man whose own part of the arrow is barred. On a straight march he goes the shortest way, if that leads there. */
  private besides(from: Vec, line: Vec[], straight: boolean): Vec[] {
    const ways = [...(straight ? [this.draw([from], line.slice(-1))] : []), this.draw([from], line)];
    const short = (way: Vec[]) => apart(way.at(-1) ?? from, line.at(-1)!);
    return ways.reduce((a, b) => (short(b) < short(a) - 12 * this.metres && length([from, ...b]) <= DETOUR * apart(from, line.at(-1)!) ? b : a));
  }

  /** The bends of the shortest way between two places that see nothing of each other, or none when there is no way. */
  private round(from: Vec, to: Vec): Vec[] {
    const bends: Vec[] = [];
    for (let at: Vec | null = from; at; ) {
      at = this.ways?.way(at, to) ?? null;
      if (at) bends.push(at);
      if (bends.length > 40) return [];
    }
    return this.ways?.open(bends.at(-1) ?? from, to) ? [...bends, to] : [];
  }

  /**
   * The arrows of those who have been placed elsewhere. A march still ends where it was drawn, without the points they have
   * been put beyond. Ground to give goes along with them, and so does a march that would all lie behind them.
   */
  private onward(orders: Orders, placed: Orders, picked: string[]): Orders {
    const next: Record<string, Order> = { ...placed };
    for (const { units, frame, path, target } of this.pieces(placed)) {
      const moved = units.filter((id) => picked.includes(id));
      if (!moved.length || !path.length) continue;
      const lies = (i: number) => (i + 1 < path.length && inside(path[i], frame)) || givesGround(frame, path.slice(i), target)
        || moved.some((id) => givesGround(placed[id].start, orders[id].path.slice(i), orders[id].target));
      const steps = Math.min(...moved.map((id) => orders[id].path.length));
      const gave = givesGround(orders[moved[0]].start, orders[moved[0]].path, orders[moved[0]].target);
      const past = gave ? -1 : path.slice(0, steps).findIndex((_, i) => !lies(i));
      for (const id of moved) next[id] = { ...placed[id], path: past >= 0 ? orders[id].path.slice(past)
        : orders[id].path.map((p) => this.land(held(add(p, minus(placed[id].start.at, orders[id].start.at)), this.field))) };
    }
    return next;
  }

  /** Lines the front of those picked up with a neighbour's when it is nearly so already. */
  private beside({ orders, picked }: Sheet, by: Vec): Vec {
    const own = this.frame(picked.map((id) => orders[id]));
    const ahead = heading(own.facing);
    const front = dot(add(own.at, by), ahead) + own.depth / 2;
    let slip = 7 * this.metres;
    let found = 0;
    for (const { units, frame } of this.pieces(orders)) {
      if (picked.includes(units[0]) || Math.abs(wrap(frame.facing - own.facing)) > STRAIGHT) continue;
      const off = dot(frame.at, ahead) + frame.depth / 2 - front;
      if (Math.abs(off) < slip) [slip, found] = [Math.abs(off), off];
    }
    return add(by, ahead, found);
  }

  /** Moves everyone picked, kept on our ground and off each other's feet. */
  private settle({ orders, picked }: Sheet, wanted: Vec): Orders | undefined {
    const own = new Set(picked);
    // In the middle of a battle friends stand among each other already.
    const others = this.now ? [] : Object.keys(orders).filter((id) => !own.has(id)).map((id) => this.block(orders[id]));
    const mine = picked.map((id) => this.block(orders[id]));
    const keep = (by: Vec) => picked.reduce((all, id) => {
      const to = add(orders[id].start.at, all);
      return add(all, minus(this.land(held(to, this.home(id))), to));
    }, by);
    let by = keep(wanted);
    for (let tries = 0; tries < 16; tries++) {
      let push: Vec | undefined;
      let most = 0;
      for (const block of mine) {
        const now = { ...block, at: add(block.at, by) };
        const far = Math.hypot(now.width, now.depth) / 2;
        for (const other of others) {
          if (apart(now.at, other.at) > far + Math.hypot(other.width, other.depth) / 2) continue;
          const off = parting(now, other);
          if (off && Math.hypot(off.x, off.y) > most) [push, most] = [off, Math.hypot(off.x, off.y)];
        }
      }
      if (!push) return { ...orders, ...Object.fromEntries(picked.map((id) => [id, stand(orders[id], add(orders[id].start.at, by))])) };
      by = keep(add(by, push, 1.001));
    }
    return undefined;
  }

  /** Draws the arrow of one piece. Everyone picked goes along, wheeling where it bends, so that the line stays a line. */
  private send({ orders, picked }: Sheet, unit: string, kept: Vec[], hand: Vec[], rest: Vec[] = []): Orders {
    const { frame } = this.pieceOf(orders, unit);
    // A march bent onto an enemy ends there, because nobody walks on through him.
    if (rest.length && hand.length && this.enemyAt(hand.at(-1)!)) return this.send({ orders, picked }, unit, kept, hand);
    const led = this.draw(kept, hand);
    const drawn = rest.length ? [...led, ...this.draw([led.at(-1) ?? frame.at], rest)] : led;
    const going = (picked.includes(unit) ? picked : this.together(orders, unit)).filter((id) => this.moves(id));
    if (!going.length) return orders;
    const places = going.map((id) => minus(orders[id].start.at, frame.at));
    const turns = this.wheel(frame, drawn, places);
    // A sharp turn on the first steps would send the outer ones out sideways and back, so they make straight for their place further on.
    const spread = Math.max(...places.map((p) => Math.hypot(p.x, p.y)));
    while (drawn.length > 1 && apart(frame.at, drawn[0]) < 2 * spread * Math.abs(Math.sin(turns[0] / 2))) (drawn.shift(), turns.shift());
    const foe = drawn.length ? this.enemyAt(drawn.at(-1)!) : undefined;
    const straight = drawn.length > 0 && bent([frame.at, ...drawn]) <= BENT;
    // Nobody is pushed off the field at the side: the whole body stops where the first of them would come to its edge.
    if (!this.leaves && !foe && straight) {
      // The whole way is made shorter, for cut off at the edge it would end in a hook along it.
      const share = (from: number, by: number, min: number, max: number) => (from < min || from > max || !by ? 1 : ((by > 0 ? max : min) - from) / by);
      const { min, max } = this.inner;
      const fits = Math.min(1, ...drawn.flatMap((p) => going.flatMap((id) => {
        const { at } = orders[id].start, by = minus(p, frame.at);
        return [share(at.x, by.x, min.x, max.x), share(at.y, by.y, min.y, max.y)];
      })));
      for (const [i, p] of drawn.entries()) drawn[i] = add(frame.at, minus(p, frame.at), fits);
    }
    if (!this.leaves && !foe && !straight) for (const [i, p] of drawn.entries()) {
      const over = places.map((from) => add(p, turn(from, turns[i]))).map((q) => minus(held(q, this.inner), q));
      const most = (all: number[]) => all.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
      drawn[i] = add(p, point(most(over.map((o) => o.x)), most(over.map((o) => o.y))));
    }

    if (foe && !rest.length) {
      const all = this.eachAt({ orders, picked: going }, frame, drawn, foe);
      if (all) return all;
    }

    const next: Record<string, Order> = { ...orders };
    for (const id of going) {
      const { unit: name, start, group, target: old, end: front } = orders[id];
      const order: Order = { unit: name, start, path: [], ...(group && { group }) };
      if (this.isHome(frame, drawn.at(-1))) {
        next[id] = order;
        continue;
      }
      const from = minus(start.at, frame.at);
      const line = drawn.map((p, i) => this.land(held(add(p, turn(from, turns[i])), this.leaves ? this.field : this.inner)));
      const path = this.isOpen([start.at, ...line]) ? line : this.besides(start.at, line, straight);
      const target = rest.length ? old : KINDS[this.units.get(id)!.kind].attack > 0 && foe ? nearest(path.at(-1) ?? start.at, foe).unit : undefined;
      // Called back in the middle of a battle, they face the enemy again when they get there.
      const end = target || (!this.now && givesGround(start, path)) || !path.length ? undefined
        : rest.length && front ? front : { facing: wrap(start.facing + (turns.at(-1) ?? 0)), width: start.width };
      next[id] = { ...order, path, ...(end && { end }), ...(target && { target }) };
    }
    return next;
  }

  /** Sends several lines at an enemy line, each at the part of it that lies across from its own place among them. One line goes where it was sent. */
  private eachAt({ orders, picked }: Sheet, frame: Block, drawn: Vec[], foe: Order[]): Orders | undefined {
    const pieces = this.pieces(orders).map((p) => ({ frame: p.frame, own: p.units.filter((id) => picked.includes(id)) })).filter(({ own }) => own.length);
    if (pieces.length < 2) return undefined;
    const middling = pieces.reduce((sum, p) => add(sum, p.frame.at, 1 / pieces.length), point(0, 0));
    const right = rightOf(angleOf(minus(drawn.at(-1)!, middling)));
    const along = (p: Vec) => dot(p, right);
    const marks = foe.map((o) => o.start.at).sort((a, b) => along(a) - along(b));
    return pieces.sort((a, b) => along(a.frame.at) - along(b.frame.at)).reduce((all, { frame: { at }, own }, i) => {
      const way = [...drawn.slice(0, -1).map((p) => add(p, minus(at, frame.at))), marks[Math.floor(((i + 0.5) / pieces.length) * marks.length)]];
      return this.send({ orders: all, picked: own }, own[0], [at], way);
    }, orders);
  }

  /**
   * How far the line has turned at every point of its arrow. On a straight one it keeps its front, and the more the arrow
   * bends the more it wheels, as far as the way is long enough for nobody to walk against the march. So it changes little
   * when the hand moves little.
   */
  private wheel(frame: Block, path: Vec[], places: Vec[]): number[] {
    if (path.length === 0 || givesGround(frame, path)) return path.map(() => 0);
    const line = [frame.at, ...path];
    const share = Math.min(1, Math.max(0, bent(line) - BENT) / (WHEELS - BENT));
    if (!share) return path.map(() => 0);
    const ways = path.map((p, i) => angleOf(minus(p, line[i])));
    // The last twitch of the hand should not swing a whole line about.
    ways[ways.length - 1] = angleOf(minus(line.at(-1)!, before(line, 60 * this.metres)));
    const turns = [0];
    for (const [i, way] of ways.entries()) {
      const wanted = wrap(way + wrap(ways[Math.min(i + 1, ways.length - 1)] - way) / 2 - frame.facing) * share;
      const [from, leg] = [turns[i], minus(line[i + 1], line[i])];
      const goes = (share: number) => places.every((p) =>
        dot(add(leg, minus(turn(p, from + wrap(wanted - from) * share), turn(p, from))), leg) >= 0.1 * dot(leg, leg));
      let [free, stuck] = [0, 1];
      while (free < 1 && goes(Math.min(1, free + 1 / 12))) free = Math.min(1, free + 1 / 12);
      if (free < 1) {
        stuck = Math.min(1, free + 1 / 12);
        for (let k = 0; k < 6; k++) if (goes((free + stuck) / 2)) free = (free + stuck) / 2; else stuck = (free + stuck) / 2;
      }
      turns.push(from + wrap(wanted - from) * free);
    }
    return turns.slice(1);
  }

  /** Whether an arrow was pulled back to where it came from. */
  private isHome(frame: Block, end: Vec | undefined) {
    if (!end) return true;
    const from = minus(end, frame.at);
    return Math.abs(dot(from, heading(frame.facing))) < Math.min(frame.depth / 2, 24 * this.metres) + 8 * this.metres
      && Math.abs(dot(from, rightOf(frame.facing))) < Math.min(frame.width / 2, 30 * this.metres) + 8 * this.metres;
  }

  private isOpen(line: Vec[]) {
    return line.every((p, i) => !i || !across(line[i - 1], p, this.barred));
  }

  /** The enemies an arrow ending here is drawn onto: the whole line of whoever stands there. */
  private enemyAt(p: Vec): Order[] | undefined {
    const lines = this.pieces(this.enemy);
    const near = (units: string[], reach: number) => units.filter((id) => inside(p, this.block(this.enemy[id]), reach * this.metres)).length;
    // The gap between two units of one line is part of that line.
    const hit = lines.find(({ units }) => near(units, 10)) ?? lines.find(({ units }) => near(units, 26) > 1);
    return hit?.units.map((id) => this.enemy[id]);
  }
}

/** How many times longer a line is than the straight way to its end. */
const length = (line: Vec[]) => line.slice(1).reduce((sum, p, i) => sum + apart(p, line[i]), 0);
const bent = (line: Vec[]) => length(line) / Math.max(1, apart(line[0], line.at(-1)!));
/** The point of a line that lies so far before its end. */
const before = (line: Vec[], far: number): Vec => {
  for (let i = line.length - 1; i > 0; i--) {
    const leg = apart(line[i], line[i - 1]);
    if (leg >= far) return add(line[i], minus(line[i - 1], line[i]), far / leg);
    far -= leg;
  }
  return line[0];
};
const middle = (points: Vec[]) => points.reduce((sum, p) => add(sum, p, 1 / points.length), point(0, 0));
const nearest = (p: Vec, orders: Order[]) =>
  orders.reduce((best, o) => (apart(p, o.start.at) < apart(p, best.start.at) ? o : best));
const held = (p: Vec, a: Zone) => point(Math.max(a.min.x, Math.min(a.max.x, p.x)), Math.max(a.min.y, Math.min(a.max.y, p.y)));
const stand = (order: Order, to: Vec): Order => ({ ...order, start: { ...order.start, at: to } });
export const byUnit = (plan: readonly Order[]): Orders => Object.fromEntries(plan.map((o) => [o.unit, o]));

/** An arrow that starts backwards and ends behind them: they hold until struck, then give ground along it, unless it ends on an enemy. The rules read it the same way. */
export const givesGround = ({ at, facing }: Pick<Block, "at" | "facing">, path: Vec[], target?: string) =>
  !target && path.length > 0 && Math.abs(wrap(angleOf(minus(path[0], at)) - facing)) > (Math.PI * 2) / 3 &&
  Math.abs(wrap(angleOf(minus(path[path.length - 1], at)) - facing)) > Math.PI / 2;
