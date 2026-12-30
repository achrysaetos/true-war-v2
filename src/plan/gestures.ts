import { KINDS, PACE } from "../rules/kinds.ts";
import { ranks, widths } from "../shared/formation.ts";
import type { Order, Scenario, Unit, Vec } from "../shared/types.ts";
import {
  add, angleOf, apart, ashore, dot, heading, inside, minus, nearestOn, parting, point, rightOf, steady, trace, turn, wrap,
  type Block,
} from "./geometry.ts";

export type Orders = Readonly<Record<string, Order>>;
type Area = Scenario["armies"][0]["zone"];

/** What the hand has hold of. Everything a player can do is one of these. */
export type Grip =
  | { on: "body"; unit: string }
  | { on: "arrow"; unit: string; kept: Vec[] }
  | { on: "end"; right: boolean }
  | { on: "ground" };

export type Sheet = { orders: Orders; picked: string[] };

/** Within four degrees counts as straight. */
const STRAIGHT = Math.PI / 45;

/** Reach and slack are in screen pixels, so that they feel the same on every screen. */
export class Hand {
  /** How many metres a screen pixel covers. */
  metres: number;
  reach: number;
  private readonly units: Map<string, Unit>;
  private readonly field: Area;
  readonly ours: Area;
  readonly enemy: Orders;
  private readonly rivers: Vec[][];
  constructor(scenario: Scenario, metres: number, reach = 14) {
    this.metres = metres;
    this.reach = reach;
    this.units = new Map(scenario.units.map((u) => [u.id, u]));
    this.field = { min: point(0, 0), max: point(scenario.ground.width, scenario.ground.height) };
    this.ours = scenario.armies[0].zone;
    this.rivers = scenario.ground.areas.filter((a) => !PACE[a.kind].foot).map((a) => a.outline);
    this.enemy = byUnit(scenario.armies[1].plan);
  }

  block(order: Order): Block {
    const { kind, men } = this.units.get(order.unit)!;
    return { ...order.start, depth: ranks(kind, men, order.start.width).depth };
  }

  /** How far from its body a unit that holds its ground reaches out, by blade or by missile. */
  ring(order: Order): number {
    const { ring, missile } = KINDS[this.units.get(order.unit)!.kind];
    return ring || (missile?.range ?? 0);
  }

  /** Nobody crosses a river. The margin leaves room for the line to be straightened a little. */
  private readonly land = (p: Vec) => ashore(p, this.rivers, 2 + 5 * this.metres);
  wet(p: Vec) {
    return this.rivers.length > 0 && apart(p, ashore(p, this.rivers, 0)) > 1e-6;
  }

  private limits(id: string) {
    const { kind, men } = this.units.get(id)!;
    return widths(kind, men);
  }

  /** Where a body's arrow ends; a body without orders shows a short one, waiting to be pulled. */
  tip(order: Order): Vec {
    return order.path.at(-1)
      ?? add(order.start.at, heading(order.start.facing), this.block(order).depth / 2 + 24 * this.metres);
  }

  /** One frame around everyone picked: its two ends are what widens and turns the line. */
  frame({ orders, picked }: Sheet): Block | undefined {
    if (!picked.length) return undefined;
    const blocks = picked.map((id) => this.block(orders[id]));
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

  ends(frame: Block): { left: Vec; right: Vec } {
    const out = frame.width / 2 + 12 * this.metres;
    return { left: add(frame.at, rightOf(frame.facing), -out), right: add(frame.at, rightOf(frame.facing), out) };
  }

  /** What lies under the hand, smallest things first. */
  feel(sheet: Sheet, p: Vec): Grip {
    const near = this.reach * this.metres;
    const frame = this.frame(sheet);
    const spots: { grip: Grip; off: number }[] = [];
    if (frame) {
      const ends = this.ends(frame);
      spots.push({ grip: { on: "end", right: false }, off: apart(p, ends.left) });
      spots.push({ grip: { on: "end", right: true }, off: apart(p, ends.right) });
    }
    for (const [id, order] of Object.entries(sheet.orders))
      spots.push({ grip: { on: "arrow", unit: id, kept: [order.start.at, ...order.path] }, off: apart(p, this.tip(order)) });
    const spot = spots.sort((a, b) => a.off - b.off)[0];
    if (spot && spot.off <= near) return spot.grip;

    const bodies = Object.entries(sheet.orders).filter(([, o]) => inside(p, this.block(o), 5 * this.metres));
    bodies.sort((a, b) => apart(p, a[1].start.at) - apart(p, b[1].start.at));
    if (bodies[0]) return { on: "body", unit: bodies[0][0] };

    let best: Grip = { on: "ground" };
    let least = near * 0.7;
    for (const [id, order] of Object.entries(sheet.orders)) {
      const line = [order.start.at, ...order.path];
      for (let i = 1; i < line.length; i++) {
        const spotOn = nearestOn(p, line[i - 1], line[i]);
        if (apart(p, spotOn) >= least) continue;
        least = apart(p, spotOn);
        best = { on: "arrow", unit: id, kept: [...line.slice(0, i), spotOn] };
      }
    }
    return best;
  }

  /** Pressing a body that is not among those picked picks it alone. */
  press({ orders, picked }: Sheet, grip: Grip): Sheet {
    if (grip.on === "end") return { orders, picked };
    if (grip.on === "ground") return { orders, picked: [] };
    return { orders, picked: picked.includes(grip.unit) ? picked : [grip.unit] };
  }

  /** The whole gesture so far, from the sheet as it was at the press. The first point of `way` is the press itself. */
  drag(sheet: Sheet, grip: Grip, way: Vec[]): Sheet {
    const hand = way.map((p) => held(p, this.field));
    switch (grip.on) {
      case "ground": return { ...sheet, picked: this.boxed(sheet.orders, hand[0], hand.at(-1)!) };
      case "end": return { ...sheet, orders: this.stretch(sheet, grip.right, hand) };
      case "arrow": return { ...sheet, orders: this.send(sheet, grip.unit, grip.kept, hand.slice(1)) };
      case "body": return { ...sheet, orders: this.place(sheet, grip.unit, hand) };
    }
  }

  private boxed(orders: Orders, a: Vec, b: Vec) {
    const [l, r, d, u] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)];
    return Object.keys(orders).filter((id) => {
      const { x, y } = orders[id].start.at;
      return x >= l && x <= r && y >= d && y <= u;
    });
  }

  /** Inside our ground the body itself moves. Pulled past the edge, it stays home and an arrow follows the hand. */
  private place(sheet: Sheet, unit: string, hand: Vec[]): Orders {
    const { ours } = this;
    const by = minus(hand.at(-1)!, hand[0]);
    const wanted = add(sheet.orders[unit].start.at, by);
    if (apart(wanted, held(wanted, ours)) > 22 * this.metres)
      return this.send(sheet, unit, [sheet.orders[unit].start.at], hand.slice(1));
    return this.settle(sheet, this.beside(sheet, unit, by)) ?? sheet.orders;
  }

  /** Lines a body's front up with a neighbour's when it is nearly so already. */
  private beside({ orders, picked }: Sheet, unit: string, by: Vec): Vec {
    const order = orders[unit];
    const ahead = heading(order.start.facing);
    const front = dot(add(order.start.at, by), ahead) + this.block(order).depth / 2;
    let slip = 7 * this.metres;
    let found = 0;
    for (const [id, other] of Object.entries(orders)) {
      if (picked.includes(id) || Math.abs(wrap(other.start.facing - order.start.facing)) > STRAIGHT) continue;
      const off = dot(other.start.at, ahead) + this.block(other).depth / 2 - front;
      if (Math.abs(off) < slip) [slip, found] = [Math.abs(off), off];
    }
    return add(by, ahead, found);
  }

  /** Moves everyone picked, kept on our ground and off each other's feet. */
  private settle({ orders, picked }: Sheet, wanted: Vec): Orders | undefined {
    const { ours } = this;
    const others = Object.keys(orders).filter((id) => !picked.includes(id));
    const moved = (by: Vec) => picked.map((id) => stand(orders[id], add(orders[id].start.at, by)));
    const keep = (by: Vec) => picked.reduce((all, id) => {
      const to = add(orders[id].start.at, all);
      return add(all, minus(this.land(held(to, ours)), to));
    }, by);
    let by = keep(wanted);
    for (let tries = 0; tries < 12; tries++) {
      let push: Vec | undefined;
      const now = moved(by);
      for (let i = 0; i < picked.length && !push; i++)
        for (const id of others) if ((push = parting(this.block(now[i]), this.block(orders[id])))) break;
      if (!push) return { ...orders, ...Object.fromEntries(picked.map((id, i) => [id, now[i]])) };
      by = keep(add(by, push, 1.001));
    }
    return undefined;
  }

  /** One end goes with the hand, the other stays where it is. Everyone picked widens and turns together. */
  private stretch(sheet: Sheet, right: boolean, hand: Vec[]): Orders {
    const { orders, picked } = sheet;
    const frame = this.frame(sheet)!;
    const side = right ? 1 : -1;
    const along = rightOf(frame.facing);
    const anchor = add(frame.at, along, (-side * frame.width) / 2);
    const end = add(add(frame.at, along, (side * frame.width) / 2), minus(hand.at(-1)!, hand[0]));
    const line = minus(end, anchor);
    let by = wrap(angleOf(line) - angleOf(point(along.x * side, along.y * side)));
    if (Math.abs(by) < STRAIGHT) by = 0;
    const square = Math.round((frame.facing + by) / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(wrap(frame.facing + by - square)) < STRAIGHT) by = wrap(square - frame.facing);

    const share = (id: string) => orders[id].start.width;
    const tightest = Math.max(...picked.map((id) => this.limits(id).min / share(id)));
    const alone = picked.length === 1;
    const widest = alone ? this.limits(picked[0]).max / share(picked[0]) : Infinity;
    const scale = Math.min(widest, Math.max(tightest, Math.hypot(line.x, line.y) / frame.width));

    const next: Record<string, Order> = { ...orders };
    for (const id of picked) {
      const old = orders[id].start;
      const from = minus(old.at, anchor);
      const across = dot(from, along) * scale;
      const back = dot(from, heading(frame.facing));
      const spot = turn(add(add(point(0, 0), along, across), heading(frame.facing), back), by);
      next[id] = {
        ...orders[id],
        start: {
          at: held(add(anchor, spot), this.ours),
          facing: wrap(old.facing + by),
          width: Math.min(this.limits(id).max, old.width * scale),
        },
      };
    }
    return this.settle({ orders: next, picked }, point(0, 0)) ?? orders;
  }

  /** Draws the arrow of one body; everyone else picked gets the same arrow from where he stands. */
  private send({ orders, picked }: Sheet, unit: string, kept: Vec[], hand: Vec[]): Orders {
    const led = orders[unit];
    const home = this.block(led);
    const draw = (from: Vec[], way: Vec[]) => steady(trace(from, way, 6 * this.metres, this.land), 4 * this.metres).slice(1);
    const drawn = draw(kept, hand);
    const back = !drawn.length || inside(drawn.at(-1)!, home, 8 * this.metres);
    const next: Record<string, Order> = { ...orders };
    for (const id of picked.includes(unit) ? picked : [unit]) {
      const { unit: name, start } = orders[id];
      const order: Order = { unit: name, start, path: [] };
      const shift = minus(start.at, led.start.at);
      const path = back ? [] : id === unit ? drawn : draw([start.at], drawn.map((p) => held(add(p, shift), this.field)));
      const target = path.length ? this.enemyAt(path.at(-1)!) : undefined;
      next[id] = target ? { ...order, path, target } : { ...order, path };
    }
    return next;
  }

  enemyAt(p: Vec): string | undefined {
    return Object.keys(this.enemy).find((id) => inside(p, this.block(this.enemy[id]), 6 * this.metres));
  }
}

const held = (p: Vec, a: Area) => point(Math.max(a.min.x, Math.min(a.max.x, p.x)), Math.max(a.min.y, Math.min(a.max.y, p.y)));
const stand = (order: Order, to: Vec): Order => ({ ...order, start: { ...order.start, at: to } });
export const byUnit = (plan: readonly Order[]): Orders => Object.fromEntries(plan.map((o) => [o.unit, o]));

/** An arrow that starts backwards: they hold until struck, then give ground along it. The rules read it the same way. */
export const givesGround = ({ start, path }: Order) =>
  path.length > 0 && Math.abs(wrap(angleOf(minus(path[0], start.at)) - start.facing)) > (Math.PI * 2) / 3;
