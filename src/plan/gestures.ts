import { KINDS, PACE } from "../rules/kinds.ts";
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
  /** The arrow by its head, or by its middle: then `rest` stays and the line is bent between the two. */
  | { on: "arrow"; unit: string; kept: Vec[]; rest?: Vec[] }
  | { on: "end"; right: boolean }
  | { on: "middle" }
  | { on: "ground"; foe?: string };

export type Sheet = { orders: Orders; picked: string[] };
/** Units that act as one: a wing, a line, or a unit that was taken out. They share one arrow. */
export type Piece = { units: string[]; places: Vec[]; frame: Block; path: Vec[]; target?: string };

/** Within four degrees counts as straight. */
const STRAIGHT = Math.PI / 45;

/** Reach and slack are in screen pixels, so that they feel the same on every screen. */
export class Hand {
  /** How many metres a screen pixel covers. */
  metres: number;
  /** A finger needs more room than a mouse. */
  touch = false;
  private readonly units: Map<string, Unit>;
  private readonly groups: Scenario["groups"];
  private readonly field: Zone;
  /** Where each of ours may set up. */
  private readonly homes: Map<string, Zone>;
  private readonly enemy: Orders;
  /** Rivers, and whatever else no foot can cross. */
  private readonly barred: Barred;
  private readonly ways: Ways | null;
  /** In the middle of a battle: how everyone stands. Nobody can be placed any more, only sent, turned and widened. */
  private readonly now?: Map<string, UnitState>;
  constructor(scenario: Scenario, metres: number, midway?: UnitState[]) {
    this.metres = metres;
    this.now = midway && new Map(scenario.units.map((u, i) => [u.id, midway[i]]));
    this.units = new Map(scenario.units.map((u) => [u.id, u]));
    this.groups = scenario.groups;
    this.field = { min: point(0, 0), max: point(scenario.ground.width, scenario.ground.height) };
    this.homes = new Map(scenario.units.map((u) => [u.id, midway ? this.field : zoneOf(scenario, u)]));
    this.barred = { outlines: scenario.ground.areas.filter((a) => PACE[a.kind].foot === 0).map((a) => a.outline), margin: 2 };
    this.ways = waysOf(scenario.ground, false);
    this.enemy = byUnit(scenario.armies[1].plan);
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

  private readonly land = (p: Vec) => clearOf(p, this.barred) ?? p;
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
  private frame(orders: Order[]): Block {
    const blocks = orders.map((o) => this.block(o));
    const sum = blocks.reduce((all, b) => add(all, heading(b.facing)), point(0, 0));
    const facing = blocks.length === 1 || Math.hypot(sum.x, sum.y) < 1e-6 ? blocks[0].facing : angleOf(sum);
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

  /** The handles of whoever is picked: the two ends widen and turn the line, the one behind its middle bows it. */
  handles({ orders, picked }: Sheet): { left: Vec; right: Vec; middle?: Vec } | undefined {
    if (!picked.length) return undefined;
    const all = picked.map((id) => orders[id]);
    const frame = this.frame(all);
    const [ahead, right] = [heading(frame.facing), rightOf(frame.facing)];
    const lanes = all.map((o) => ({ from: minus(o.start.at, frame.at), block: this.block(o) }));
    // Each beside whoever stands outermost, who may be well before or behind the middle of a stepped line.
    const end = (side: 1 | -1) => {
      const out = lanes.map(({ from, block }) => side * dot(from, right) + block.width / 2), most = Math.max(...out);
      const deep = lanes.filter((_, i) => out[i] > most - 12 * this.metres).map(({ from }) => dot(from, ahead));
      return add(add(frame.at, right, side * (frame.width / 2 + 12 * this.metres)), ahead, (Math.min(...deep) + Math.max(...deep)) / 2);
    };
    const ends = { left: end(-1), right: end(1) };
    if (lanes.filter(({ from }) => Math.abs(dot(from, right)) > frame.width / 8).length < 2 || all.length < 3) return ends;
    const central = lanes.filter(({ from, block }) => Math.abs(dot(from, right)) <= block.width);
    // Behind them, or before them when their arrow leads backwards.
    const side = all.some((o) => givesGround(o.start, o.path, o.target)) ? 1 : -1;
    const edge = Math.max(-frame.depth / 2, ...central.map(({ from, block }) => side * dot(from, ahead) + block.depth / 2));
    return { ...ends, middle: add(frame.at, ahead, side * (edge + 14 * this.metres)) };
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
    const handles = this.handles(sheet);
    const pieces = this.pieces(sheet.orders);
    const chosen = (piece: Piece) => piece.units.some((id) => sheet.picked.includes(id));
    const spots: { grip: Grip; off: number; of?: Piece }[] = [];
    if (handles) {
      spots.push({ grip: { on: "end", right: false }, off: apart(p, handles.left) });
      spots.push({ grip: { on: "end", right: true }, off: apart(p, handles.right) });
      if (handles.middle) spots.push({ grip: { on: "middle" }, off: apart(p, handles.middle) });
    }
    for (const piece of pieces) if (piece.units.some((id) => this.moves(id)))
      spots.push({ grip: { on: "arrow", unit: piece.units[0], kept: [piece.frame.at, ...piece.path] }, off: apart(p, this.tip(piece)), of: piece });
    // Where arrows end together, as those of a marching column do, the hand takes that of whoever is picked.
    const rank = ({ of, off }: { of?: Piece; off: number }) => (of && !chosen(of) ? off + near / 2 : off);
    const spot = spots.sort((a, b) => rank(a) - rank(b))[0];
    const body = this.under(sheet, p);
    // On the unit itself a handle must be right under the hand to come before it.
    // The head of somebody else's arrow does not come before the man it lies on.
    const covered = body?.off === 0 && spot?.of && !chosen(spot.of) && !spot.of.units.includes(body.unit);
    if (spot && !covered && spot.off <= (body?.off === 0 ? Math.min(near, 8 * this.metres) : near)) return spot.grip;
    if (body) return { on: "body", unit: body.unit };

    const foe = this.enemyAt(p)?.[0].unit;
    let best: Grip = { on: "ground", ...(foe && { foe }) };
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
          ? { on: "arrow", unit: units[0], kept: line.slice(0, -1) } : { on: "arrow", unit: units[0], kept, rest };
      }
    }
    return best;
  }

  /** Pressing someone who is not among those picked picks everyone who acts with him. */
  press({ orders, picked }: Sheet, grip: Grip): Sheet {
    if (grip.on === "end" || grip.on === "middle") return { orders, picked };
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
    if (grip.on === "ground") return { ...sheet, picked: this.boxed(sheet.orders, hand[0], hand.at(-1)!) };
    const own = this.takenOut(sheet);
    switch (grip.on) {
      case "end": return { ...own, orders: this.latest(own, hand, (to) => this.stretch(own, grip.right, to)) };
      case "middle": return { ...own, orders: this.latest(own, hand, (to) => this.bow(own, to)) };
      case "arrow": return { ...own, orders: this.send(own, grip.unit, grip.kept, grip.rest ? hand.slice(-1) : hand.slice(1), grip.rest) };
      case "body": return { ...own, orders: this.place(own, grip.unit, hand) };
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

  /** Inside our ground they move. Pulled past the edge, they stay home and an arrow follows the hand. */
  private place(sheet: Sheet, unit: string, hand: Vec[]): Orders {
    const { orders } = sheet;
    const by = minus(hand.at(-1)!, hand[0]);
    const wanted = add(orders[unit].start.at, by);
    if (this.now && !this.moves(unit)) return orders;
    if (this.now || this.moves(unit) && apart(wanted, held(wanted, this.home(unit))) > 22 * this.metres) {
      // Taken by a man far from the middle, the arrow still leaves from the middle and comes to the hand on the way.
      const { at } = this.pieceOf(orders, unit).frame;
      const aside = minus(at, hand[0]);
      const gone = hand.map((p) => apart(p, hand[0]));
      const far = Math.max(...gone);
      return this.send(sheet, unit, [at], hand.slice(1).map((p, i) => add(p, aside, 1 - Math.min(1, gone[i + 1] / far))));
    }
    return this.latest(sheet, hand, (to) => {
      const placed = this.settle(sheet, this.beside(sheet, to));
      return placed && this.onward(orders, placed, sheet.picked);
    });
  }

  /** What was asked for last on the way of the hand that there was room for. */
  private latest({ orders, picked }: Sheet, hand: Vec[], shape: (by: Vec) => Orders | undefined): Orders {
    const back = Math.ceil(hand.length / 40);
    for (let i = hand.length - 1; i > 0; i -= back) {
      const next = shape(minus(hand[i], hand[0]));
      if (next && this.stands(next, picked, orders)) return this.reached(next, picked);
    }
    return orders;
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
    const line = trace(from, way, 6 * this.metres, this.barred);
    const to = way.at(-1);
    // A stroke through something nobody can cross means the ground beyond it, so the arrow takes the way round.
    if (to && !this.isBarred(to) && apart(to, line.at(-1)!) > 12 * this.metres) line.push(...this.round(line.at(-1)!, to));
    return steady(line, 4 * this.metres, this.barred).slice(1);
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

  /** One end goes with the hand, the other stays where it is. Everyone picked widens and turns together. */
  private stretch(sheet: Sheet, right: boolean, to: Vec): Orders | undefined {
    const { orders, picked } = sheet;
    const frame = this.frame(picked.map((id) => orders[id]));
    const side = right ? 1 : -1;
    const along = rightOf(frame.facing);
    // In the middle of a battle they turn about their own middle, for nobody can walk sideways.
    const anchor = this.now ? frame.at : add(frame.at, along, (-side * frame.width) / 2);
    const end = add(add(frame.at, along, (side * frame.width) / 2), to);
    const line = minus(end, anchor);
    let by = wrap(angleOf(line) - angleOf(point(along.x * side, along.y * side)));
    if (Math.abs(by) < STRAIGHT) by = 0;
    const square = Math.round((frame.facing + by) / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(wrap(frame.facing + by - square)) < STRAIGHT) by = wrap(square - frame.facing);

    const share = (id: string) => orders[id].start.width;
    const tightest = Math.max(...picked.map((id) => this.limits(id).min / share(id)));
    const alone = picked.length === 1;
    const widest = Math.min(...picked.map((id) => this.limits(id).max / share(id)));
    const scale = Math.min(widest, Math.max(tightest, Math.hypot(line.x, line.y) / apart(anchor, add(frame.at, along, (side * frame.width) / 2))));

    const next: Record<string, Order> = { ...orders };
    // Narrower units are deeper, so the lines behind move back to keep clear of those in front.
    const deeper = Math.max(1, ...picked.map((id) => {
      const wide = { ...orders[id], start: { ...orders[id].start, width: share(id) * scale } };
      return this.block(wide).depth / this.block(orders[id]).depth;
    }));
    for (const id of picked) {
      const old = orders[id].start;
      const from = minus(old.at, anchor);
      const across = dot(from, along) * scale;
      const back = dot(from, heading(frame.facing)) * (alone ? 1 : deeper);
      const spot = turn(add(add(point(0, 0), along, across), heading(frame.facing), back), by);
      next[id] = {
        ...orders[id],
        start: { at: add(anchor, spot), facing: wrap(old.facing + by), width: share(id) * scale },
      };
    }
    return this.settle({ orders: next, picked }, point(0, 0));
  }

  /** The middle of the line goes with the hand, forward or back, and its ends stay. */
  private bow(sheet: Sheet, to: Vec): Orders | undefined {
    const { orders, picked } = sheet;
    const frame = this.frame(picked.map((id) => orders[id]));
    const ahead = heading(frame.facing);
    const by = dot(to, ahead);
    const reach = Math.max(...picked.map((id) => Math.abs(dot(minus(orders[id].start.at, frame.at), rightOf(frame.facing)))));
    const next: Record<string, Order> = { ...orders };
    for (const id of picked) {
      const { at } = orders[id].start;
      const share = dot(minus(at, frame.at), rightOf(frame.facing)) / reach;
      next[id] = stand(orders[id], add(at, ahead, by * (1 - share * share)));
    }
    return this.settle({ orders: next, picked }, point(0, 0));
  }

  /** Draws the arrow of one piece. Everyone picked goes along, wheeling where it bends, so that the line stays a line. */
  private send({ orders, picked }: Sheet, unit: string, kept: Vec[], hand: Vec[], rest: Vec[] = []): Orders {
    const { frame } = this.pieceOf(orders, unit);
    // A march bent onto an enemy ends there, because nobody walks on through him.
    if (rest.length && hand.length && this.enemyAt(hand.at(-1)!)) return this.send({ orders, picked }, unit, kept, hand);
    const bent = this.draw(kept, hand);
    const drawn = rest.length ? [...bent, ...this.draw([bent.at(-1) ?? frame.at], rest)] : bent;
    const going = (picked.includes(unit) ? picked : this.together(orders, unit)).filter((id) => this.moves(id));
    if (!going.length) return orders;
    const places = going.map((id) => minus(orders[id].start.at, frame.at));
    const turns = this.wheel(frame, drawn, places);
    // A sharp turn on the first steps would send the outer ones out sideways and back, so they make straight for their place further on.
    const spread = Math.max(...places.map((p) => Math.hypot(p.x, p.y)));
    while (drawn.length > 1 && apart(frame.at, drawn[0]) < 2 * spread * Math.abs(Math.sin(turns[0] / 2))) (drawn.shift(), turns.shift());
    const foe = drawn.length ? this.enemyAt(drawn.at(-1)!) : undefined;

    const next: Record<string, Order> = { ...orders };
    for (const id of going) {
      const { unit: name, start, group, target: old } = orders[id];
      const order: Order = { unit: name, start, path: [], ...(group && { group }) };
      if (this.isHome(frame, drawn.at(-1))) {
        next[id] = order;
        continue;
      }
      const from = minus(start.at, frame.at);
      const line = drawn.map((p, i) => this.land(held(add(p, turn(from, turns[i])), this.field)));
      const path = this.isOpen([start.at, ...line]) ? line : this.draw([start.at], line);
      const target = rest.length ? old : KINDS[this.units.get(id)!.kind].attack > 0 && foe ? nearest(path.at(-1) ?? start.at, foe).unit : undefined;
      // Called back in the middle of a battle, they face the enemy again when they get there.
      const end = this.now && !target && givesGround(start, path) ? { facing: start.facing, width: start.width } : undefined;
      next[id] = { ...order, path, ...(end && { end }), ...(target && { target }) };
    }
    return next;
  }

  /** How far the line has turned at every point of its arrow. */
  private wheel(frame: Block, path: Vec[], places: Vec[]): number[] {
    const straight = path.map(() => 0);
    const line = [frame.at, ...path];
    if (path.length === 0 || givesGround(frame, path)) return straight;
    const ways = path.map((p, i) => angleOf(minus(p, line[i])));
    // The last twitch of the hand should not swing a whole line about.
    let last = line.length - 2;
    while (last > 0 && apart(line[last], line.at(-1)!) < 40 * this.metres) last--;
    ways[ways.length - 1] = angleOf(minus(line.at(-1)!, line[last]));
    const turns = ways.map((way, i) => {
      const next = ways[Math.min(i + 1, ways.length - 1)];
      const by = wrap(way + wrap(next - way) / 2 - frame.facing);
      return Math.abs(by) < STRAIGHT * 2 ? 0 : by;
    });
    // A wide line on a short, sharp turn: the inner end would have to walk backwards, which means something else.
    const backwards = places.some((from) => {
      const to = add(path[0], turn(from, turns[0]));
      return givesGround({ ...frame, at: add(frame.at, from) }, [to]);
    });
    return backwards ? straight : turns;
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
