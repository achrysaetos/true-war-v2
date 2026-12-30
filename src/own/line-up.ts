import { drawUp, MEN } from "../battles/drawn-up.ts";
import { add, apart, type Block, dot, heading, minus, parting, rightOf } from "../plan/geometry.ts";
import { corners, layout } from "../shared/formation.ts";
import type { Formation, Kind, Side, Unit, Vec } from "../shared/types.ts";
import type { Going } from "./going.ts";
import { SOLDIERS, titled } from "./soldiers.ts";
import type { Host } from "./own.ts";
import { ARMIES, bodyFor, type End, type Field, TROOPS } from "./stock.ts";

/** What a body of men is for. */
export type Role = "line" | "screen" | "horse" | "archers" | "beasts" | "train";
export const ROLE: Record<Kind, Role> = { heavy: "line", light: "line", spears: "line", skirmisher: "screen", cavalry: "horse", lightCavalry: "horse", lancer: "horse", horseArcher: "archers", camels: "train", bowmen: "line", pikes: "line", chariots: "beasts", elephants: "beasts", engines: "train", baggage: "train" };

export type Wing = "left" | "centre" | "right";
export interface Posted {
  unit: Unit;
  start: Formation;
  role: Role;
  /** Where it stands in its own army. */
  wing: Wing;
}

/** Metres left free between two bodies. */
const ROOM = 5;
/** The most bodies side by side in the line. The rest stand behind it. */
const ABREAST = 8;
/** Metres between the parts of an army, one behind the other. */
const APART = 14;

/** Metres between two places tried for a body whose own is taken. */
const STEP = 4;

/** How many companies of a troop make a body on this field, side by side and in lines, and how wide it stands. */
function bodyOf(people: string, { battle: { scale } }: Field) {
  const troop = TROOPS.get(people)!, { files, ranks, gap } = troop, { men, front } = bodyFor(troop.people), { spacing, worth = 1 }: { spacing: [number, number]; worth?: number } = MEN[troop.people], [strong, wide] = [(men * scale ** 2) / worth, front * scale];
  const off = ([abreast, lines]: number[]) => 2 * Math.abs(Math.log((abreast * lines * files * ranks) / strong)) + Math.abs(Math.log((abreast * (files * spacing[0] + gap) - gap) / wide));
  const [abreast, lines] = Array.from({ length: 8 }, (_, l) => Array.from({ length: 40 }, (_, a) => [a + 1, l + 1])).flat().reduce((best, shape) => (off(shape) < off(best) ? shape : best));
  return { troop, abreast, lines };
}

/** Real men in one body of a troop on this field. */
export function menOf(people: string, field: Field) {
  const { troop, abreast, lines } = bodyOf(people, field);
  return abreast * lines * troop.files * troop.ranks;
}

/** An army drawn up the way armies of the time stood: light troops and beasts in front, foot in the middle in one line or two, horse on both wings and the baggage behind. */
export function lineUp({ army, bodies }: Host, side: Side, field: Field, going: Going): { posted: Posted[]; groups: Record<string, { name: string; leader?: { name: string; with: string } }> } {
  const end = field.ends[side], { scale } = field.battle, ahead = heading(end.facing), right = rightOf(end.facing);
  const drawn = bodies.flatMap(([people, many]) => {
    const { troop, abreast, lines } = bodyOf(people, field);
    return Array.from({ length: many }, (_, k) => {
      const [{ unit: drawnUp, width }] = drawUp({
        side, group: troop.people, of: [troop.people], at: { x: 0, y: 0 }, facing: end.facing, abreast, files: troop.files, ranks: troop.ranks, gap: troop.gap, lines,
        back: troop.behind + troop.ranks * MEN[troop.people].spacing[1], units: [{ id: `${side ? "enemy" : "own"}-${people}-${k + 1}`, name: SOLDIERS[troop.people].name, abreast }],
      }, scale, { x: 0, y: 0 });
      const unit: Unit = { ...drawnUp, quality: SOLDIERS[troop.people].quality ?? 1 };
      return { unit, width, depth: layout(unit, width).depth, role: ROLE[unit.kind] };
    });
  });
  type Body = (typeof drawn)[number];
  const stood: (Body & { start: Formation })[] = [];
  const stand = (body: Body, across: number, back: number) => {
    const want = add(add(end.front, right, across), ahead, -back - body.depth / 2), at = spotFor(want, body, end, going, stood.map((s) => ({ ...s.start, depth: s.depth })));
    stood.push({ ...body, start: { at, facing: end.facing, width: body.width } });
  };
  /** Side by side from the middle out, the first of them in the middle. */
  const row = (all: Body[], back: number) => {
    const order = all.flatMap((_, i) => (i % 2 ? [] : [all[i]])).reverse().concat(all.filter((_, i) => i % 2));
    let x = -(order.reduce((n, b) => n + b.width + ROOM, 0) - ROOM) / 2;
    const middles = new Map(order.map((b) => { const at = x + b.width / 2; x += b.width + ROOM; return [b, at]; }));
    for (const b of all) stand(b, middles.get(b)!, back);
  };
  /** Rows one behind another, none longer than the army has room for, from this far behind its front. Tells how far back the last one reaches. */
  const rows = (all: Body[], most: number, back: number) => {
    for (let from = 0, many = 0; from < all.length; from += many) {
      let long = 0;
      for (many = 0; from + many < all.length && many < most && (!many || long + all[from + many].width <= room); many++) long += all[from + many].width + ROOM;
      const now = all.slice(from, from + many);
      row(now, back);
      back += Math.max(...now.map((b) => b.depth)) + APART;
    }
    return back;
  };
  const of = (role: Role) => drawn.filter((b) => b.role === role), worth = ({ unit: { kind, quality = 1 } }: Body) => ({ pikes: 4, heavy: 3, spears: 2 }[kind as "heavy"] ?? 1) * quality;
  const { min, max } = end.zone, room = Math.abs(right.x) * (max.x - min.x) + Math.abs(right.y) * (max.y - min.y);
  // The best foot stands in the middle of the line, and what is left over behind it.
  const line = of("line").sort((a, b) => worth(b) - worth(a)), archers = of("archers"), most = Math.max(3, Math.min(ABREAST, Math.ceil(line.length * 0.7)));
  const front = rows([...of("beasts"), ...of("screen")], 6, line.length ? 0 : rows(archers, 6, 0)), first = line.slice(0, most);
  const behind = rows(line, most, front);
  const edge = [1, 1].map(() => first.reduce((n, b) => n + b.width + ROOM, 0) / 2 + 2 * ROOM);
  const beside = (all: Body[], back: number) => all.forEach((b, i) => {
    const s = i % 2;
    stand(b, (s ? -1 : 1) * (edge[s] + b.width / 2), back);
    edge[s] += b.width + ROOM;
  });
  beside(of("horse"), front);
  if (line.length) beside(archers, front);
  rows(of("train"), 6, behind + APART);

  const width = Math.max(...stood.map((s) => Math.abs(dot(minus(s.start.at, end.front), right))), 1);
  const wingOf = (at: Vec): Wing => { const x = dot(minus(at, end.front), right) / width; return x < -0.3 ? "left" : x > 0.3 ? "right" : "centre"; };
  const groups: Record<string, { name: string; leader?: { name: string; with: string } }> = {};
  const posted = stood.map(({ unit, start, role }): Posted => {
    const wing = wingOf(start.at), alone = drawn.filter((d) => d.unit.people === unit.people).length === 1, name = titled(alone ? unit.name : `${wing} ${unit.name}`);
    const group = `${unit.id.split("-")[0]}-${wing}-${unit.people}`;
    groups[group] ??= { name };
    return { unit: { ...unit, name, group }, start, role, wing };
  });
  const guard = [...posted].sort((a, b) => Number(b.role === "line") - Number(a.role === "line") || apart(a.start.at, end.front) - apart(b.start.at, end.front))[0];
  groups[guard.unit.group!].leader = { name: ARMIES.get(army)!.general, with: guard.unit.id };
  return { posted, groups };
}

/** The place nearest to the wanted one where a body has room for itself, on ground it can march away from. */
function spotFor(want: Vec, { width, depth }: { width: number; depth: number }, { facing, zone: { min, max } }: End, going: Going, taken: Block[]): Vec {
  const fits = (at: Vec) => {
    if (!going.at(at)) return false;
    const box = corners({ at, facing, width }, depth);
    if (box.some((p) => p.x < min.x || p.x > max.x || p.y < min.y || p.y > max.y)) return false;
    if (taken.some((t) => parting({ at, facing, width: width + ROOM, depth: depth + ROOM }, t))) return false;
    const [a, b, , d] = box;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 2; j++) if (!going.at({ x: a.x + ((b.x - a.x) * i) / 4 + ((d.x - a.x) * j) / 2, y: a.y + ((b.y - a.y) * i) / 4 + ((d.y - a.y) * j) / 2 })) return false;
    return true;
  };
  // Rather a little back than far to the side.
  const ahead = heading(facing), far = (p: Vec) => { const off = minus(p, want), along = dot(off, ahead); return Math.hypot(along * (along > 0 ? 1.6 : 1), dot(off, rightOf(facing))); };
  if (fits(want)) return want;
  // Outward in squares, until no square farther out can hold a nearer place.
  let spot: Vec | undefined, least = Infinity;
  const most = (max.x - min.x + max.y - min.y) / STEP;
  for (let ring = 1; ring <= most && ring * STEP < least; ring++) for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j += Math.abs(i) === ring ? 1 : 2 * ring) {
    const at = { x: want.x + i * STEP, y: want.y + j * STEP };
    if (far(at) < least && fits(at)) (spot = at), (least = far(at));
  }
  if (!spot) throw new Error("There is no room for so many");
  return spot;
}
