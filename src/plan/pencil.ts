import { corners as around } from "../shared/formation.ts";
import { called } from "../shared/called.ts";
import { clock, moment } from "../shared/moment.ts";
import type { FieldView, Recording, Vec, Zone } from "../shared/types.ts";
import { add, apart, heading, inside, minus, point, wrap, type Block } from "./geometry.ts";
import { type Grip, type Hand, type Orders, type Sheet } from "./gestures.ts";
import type { Foresight, Meeting } from "./foresight.ts";

const LOOK = { ink: "#2e2622", paper: "#f7f3ea", figures: '"Alegreya Sans", sans-serif', letters: '"Libre Caslon Text", Caslon, Georgia, serif' } as const;
const corners = (b: Block) => around(b, b.depth);

type Scene = {
  sheet: Sheet; hover: Grip; held?: Grip; box?: [Vec, Vec];
  /** Where the hand began to lay out a front, and where it is. */
  front?: [Vec, Vec];
  recording: Recording; foresight: Foresight; seconds: number;
  /** How far what would come of the drawing has come into view, from 0 to 1. While the hand moves it is hidden, or it would change with every step. */
  shown: number;
  /** The orders as they were, when drawing in the middle of a battle. */
  first?: Orders;
};

export class Pencil {
  private readonly on: CanvasRenderingContext2D;
  private readonly field: FieldView;
  private readonly hand: Hand;
  /** The ink of each army. */
  private readonly inks: [string, string];
  /** Where the words that fill the upper left corner of the page end. */
  words: Vec = { x: 0, y: 0 };
  /** Where the line of advice stands at the foot of the page. */
  advice: Room = { l: 0, r: 0, t: 0, b: 0 };
  private lettered?: { key: string; names: Lettering[] };
  /** What stands beside each army, and the units their generals ride with. */
  private readonly titles: string[];
  private readonly generals: (string | undefined)[];
  /** Whether the enemy's arrows are drawn at all times. */
  private readonly reveals: boolean;
  constructor(on: CanvasRenderingContext2D, field: FieldView, hand: Hand, inks: [string, string], titles: string[], generals: (string | undefined)[], reveals: boolean) {
    this.reveals = reveals;
    this.titles = titles;
    this.generals = generals;
    this.inks = inks;
    this.on = on;
    this.field = field;
    this.hand = hand;
  }

  draw(s: Scene) {
    const { on, hand } = this;
    const grip = s.held ?? s.hover;
    if (s.held?.on === "front" && !s.first) for (const zone of new Set(s.sheet.picked.map((id) => hand.home(id)))) this.edge(zone);
    const { orders, picked } = s.sheet;
    const pieces = hand.pieces(orders);
    const own = grip.on === "body" || grip.on === "arrow" ? hand.together(orders, grip.unit) : [];
    // One dotted way for each line, that of the unit nearest its middle.
    const guides = new Set([...pieces, ...hand.enemies].map((piece) => hand.guide(piece)));
    const foe = grip.on === "ground" && !s.held && grip.foe ? hand.enemies.find(({ units }) => units.includes(grip.foe!))?.units ?? [] : [];
    // What will happen is shown for those in question and whoever they meet, and for enemies near the place they are sent to.
    const asked = new Set([...picked, ...own, ...foe]);
    const drawing = !!s.held && s.held.on !== "ground";
    const seen = new Set(s.shown ? asked : []);
    if (s.shown) for (const { id, foe } of s.foresight.moves) if (foe) {
      if (asked.has(id)) seen.add(foe.id);
      if (asked.has(foe.id)) seen.add(id);
    }
    if (s.shown && drawing) {
      const ends = pieces.filter(({ units, path }) => path.length && units.some((id) => picked.includes(id))).map(({ path }) => path.at(-1)!);
      const then = moment(s.recording, s.seconds);
      for (const { id, unit, side } of s.foresight.moves) if (side && ends.some((p) => apart(p, then[unit].at) < NEARBY * hand.metres)) seen.add(id);
    }
    const moves = s.foresight.moves.filter(({ id }) => seen.has(id));
    for (const move of moves) if (guides.has(move.id) || foe.includes(move.id) || !asked.has(move.id)) this.track(move.track, this.inks[move.side], (foe.includes(move.id) ? 1 : 0.5) * s.shown);
    if (this.reveals) for (const piece of hand.enemies) {
      const { units, frame, path } = piece, aim = hand.enemy[units[0]].target, way = path.length || !aim ? path : [hand.block(orders[aim]).at];
      if (way.length) this.arrow(leaving(frame, way), this.inks[1], 0.5, 6, hand.givesGround(piece));
    }
    const foes = new Set<string>();
    /** Where arrows are cut short, marked at all times and not only when the preview gets there. */
    const cuts: Meeting[] = [];
    for (const piece of pieces) {
      this.behind(pieces.filter((p) => p !== piece).flatMap(({ units }) => units).map((id) => hand.block(orders[id])));
      const strong = piece.units.some((id) => picked.includes(id) || own.includes(id));
      if (piece.path.length) {
        const [line, alpha, thick] = [leaving(piece.frame, piece.path), strong ? 0.92 : 0.6, strong ? 10 : 7];
        const guide = hand.guide(piece);
        const walked = s.shown && strong ? hand.walked(piece, orders[guide], s.foresight.moves.find((m) => m.id === guide)!) : undefined;
        const hollow = hand.givesGround(piece);
        if (walked === undefined) this.arrow(line, this.inks[0], alpha, thick, hollow);
        else {
          // What they will not get to walk is only a shadow of their arrow.
          this.arrow(line, this.inks[0], alpha * 0.45, thick);
          const { track, until, foe } = s.foresight.moves.find((m) => m.id === guide)!;
          cuts.push({ at: track.at(-1)!, seconds: until, units: [guide, foe!.id], shunned: foe!.shunned });
          this.arrow(line, this.inks[0], alpha, thick, false, walked / hand.metres - apart(piece.frame.at, line[0]) / hand.metres);
        }
      }
      else if (strong && piece.units.some((id) => hand.moves(id))) this.stub(piece.frame, hand.tip(piece), strong);
      for (const id of piece.units) {
        const { target } = orders[id];
        if (target && strong) foes.add(target);
      }
      on.restore();
    }
    for (const id of foes) this.outline(this.grown(hand.foe(id), 5), this.inks[1], 2.5, 1);
    if (!s.held) this.names(orders, !s.first);
    if (s.seconds > s.foresight.from) for (const move of moves) {
      const now = moment(s.recording, Math.min(s.seconds, move.until))[move.unit];
      // Those who are being sent are shown where they will stand, which follows the hand.
      if (drawing && picked.includes(move.id) && orders[move.id].path.length) continue;
      if (move.until && now.doing !== "gone") this.ghost(now, this.inks[move.side], s.shown);
    }
    const met = !s.shown ? [] : s.foresight.meetings.filter((m) => s.seconds >= m.seconds && m.units.some((id) => asked.has(id)));
    const crosses = this.sparse([...cuts, ...met]);
    const full = s.held ? [] : this.lettered!.names.map(({ room }) => room);
    for (const { at } of crosses) full.push(roomAt(this.field.toScreen(at), 8, 8));
    for (const m of crosses) this.clash(m, m.units.filter((id) => !asked.has(id)), full);
    for (const [side, id] of this.generals.entries()) {
      const block = id && (side ? hand.enemies.some(({ units }) => units.includes(id)) && hand.foe(id) : orders[id] && hand.block(orders[id]));
      if (block) this.star(block.at, this.inks[side]);
    }

    for (const order of Object.values(orders)) {
      const block = hand.arrived(order), strong = picked.includes(order.unit) || own.includes(order.unit);
      // A front that was laid out is always seen, and one that goes along as it stands only for those in question.
      if (block && (strong || Math.abs(block.width - order.start.width) > 1 || Math.abs(wrap(block.facing - order.start.facing)) > 0.05)) this.formed(block, strong ? 1 : 0.6);
    }
    // The men stand where they are, so a new front is drawn beside them.
    if (s.first) for (const [id, o] of Object.entries(orders)) if (o.start !== s.first[id].start) this.ghost(hand.block(o), this.inks[0]);
    for (const id of foe) this.outline(this.grown(hand.foe(id), 3), this.inks[1], 1.5, 0.9);
    const near = grip.on === "body" && !picked.includes(grip.unit) ? own : [];
    const held = [...picked, ...near].map((id) => orders[id]);
    this.rings(held.filter((o) => !o.path.length).map((o) => [hand.block(o), hand.ring(o)]));
    for (const id of near) this.outline(this.grown(hand.block(orders[id]), 3), LOOK.ink, 1.2, 0.5);
    for (const id of picked) this.outline(this.grown(hand.block(orders[id]), 3), LOOK.ink, 1.5, 0.9);
    if (s.box) this.boxed(...s.box);
    if (s.front) this.front(...s.front);
    on.globalAlpha = 1;
  }

  /** Until the next `restore`, what is drawn passes behind these, so that nobody takes an arrow that crosses him for his own. */
  private behind(blocks: Block[]) {
    this.on.save();
    for (const block of blocks) {
      const way = new Path2D();
      way.rect(0, 0, this.on.canvas.clientWidth, this.on.canvas.clientHeight);
      corners(this.grown(block, 2)).map((p) => this.field.toScreen(p)).forEach(({ x, y }, i) => (i ? way.lineTo(x, y) : way.moveTo(x, y)));
      way.closePath();
      this.on.clip(way, "evenodd");
    }
  }

  /** Letters the names. Where they go is worked out again only when something on the map has moved. */
  private names(orders: Orders, titled: boolean) {
    const { on } = this;
    // The italic joins s and p like an old long s, which reads as a misprint. Letters set apart by a hair are not joined.
    Object.assign(on, { font: `italic 400 15px ${LOOK.letters}`, letterSpacing: "0.01px", textAlign: "center", textBaseline: "middle", lineJoin: "round", globalAlpha: 0.95 });
    const { clientWidth, clientHeight } = on.canvas;
    const key = JSON.stringify([clientWidth, clientHeight, this.words, this.advice, this.field.toScreen(point(0, 0)), this.field.toScreen(point(100, 0)), on.measureText("Names").width, orders]);
    if (this.lettered?.key !== key) this.lettered = { key, names: this.places(orders, titled) };
    for (const { side, tie } of this.lettered.names) if (tie) {
      const [a, b] = tie;
      for (const [ink, thick] of [[LOOK.paper, 3], [this.inks[side], 1]] as const) {
        Object.assign(on, { strokeStyle: ink, lineWidth: thick });
        on.beginPath();
        on.moveTo(a.x, a.y);
        on.lineTo(b.x, b.y);
        on.stroke();
      }
      on.beginPath();
      on.arc(b.x, b.y, 2.2, 0, Math.PI * 2);
      on.fillStyle = LOOK.paper;
      on.fill();
    }
    for (const { side, name, at: { x, y }, title } of this.lettered.names) {
      if (title) Object.assign(on, TITLE); else Object.assign(on, { font: `italic 400 15px ${LOOK.letters}`, letterSpacing: "0.01px" });
      Object.assign(on, { fillStyle: this.inks[side], strokeStyle: LOOK.paper, lineWidth: 4 });
      on.strokeText(name, x, y);
      on.fillText(name, x, y);
    }
  }

  /**
   * Names every line beside it, behind if there is room and clear of arrows if it can be. A line hemmed in by others
   * has its name further off, tied to it by a hair. It leaves out a name that would lie on anybody or on the story, or leave the page.
   */
  private places(orders: Orders, titled: boolean): Lettering[] {
    const { on, hand } = this;
    const onPage = (b: Block) => roomOf(corners(b).map((p) => this.field.toScreen(p)));
    const armies = [hand.pieces(orders), hand.enemies];
    const bodies = armies.map((pieces, side) => pieces.map(({ units }) => units.map((id) => onPage(side ? hand.foe(id) : hand.block(orders[id])))));
    const taken = [...bodies.flat(2), this.advice];
    const story: Room = { l: 0, r: this.words.x, t: 0, b: this.words.y };
    // The paper under the story reaches further than its letters, and what lies on it is faint.
    const faint = (room: Room) => touches(room, { ...story, r: story.r + 28, b: story.b + 14 });
    const spotted = (p: Vec, right: number): Room => ({ l: p.x - 9, r: p.x + right, t: p.y - 9, b: p.y + 9 });
    const arrows = armies[0].flatMap(({ frame, path }) => {
      const line = (path.length ? leaving(frame, path) : []).map((p) => this.field.toScreen(p));
      return line.slice(1).flatMap((p, i) => {
        const steps = Math.ceil(apart(line[i], p) / 14);
        return Array.from({ length: steps }, (_, k) => spotted(add(line[i], minus(p, line[i]), (k + 1) / steps), 9));
      });
    });
    const names: Lettering[] = [], ties: Vec[][] = [], written: Room[] = [];
    if (titled) for (const [side, name] of this.titles.entries()) {
      const spot = this.titleSpot(bodies[side].flat(), bodies[1 - side].flat(), [story, ...taken], arrows, name);
      if (!spot) continue;
      names.push({ side: side as 0 | 1, name: name.toUpperCase(), at: spot.at, room: spot.room, title: true });
      taken.push(spot.room);
    }
    const hemmed: { size: number; put: () => void }[] = [];
    for (const [side, pieces] of armies.entries()) for (const [i, { units, frame }] of pieces.entries()) {
      const name = hand.called(units);
      const own = bodies[side][i], most = together(own);
      const room = most.length < own.length ? roomOf(most.flatMap(({ l, r, t, b }) => [{ x: l, y: t }, { x: r, y: b }])) : onPage(frame);
      const [x, y] = [(room.l + room.r) / 2, (room.t + room.b) / 2];
      const half = on.measureText(name).width / 2 + 4;
      const [near, far] = [half + 14, Math.max(half + 14, (room.r - room.l) / 4)];
      const { clientWidth: wide, clientHeight: high } = on.canvas;
      const inner = Math.max(half + 4, Math.min(wide - half - 4, x));
      const row = (y: number) => [x, inner, x - near, x + near, x - far, x + far, x - half * 0.85, x + half * 0.85].map((at) => ({ x: at, y }));
      const [below, above] = [row(room.b + 13), row(room.t - 13)];
      const spots = [...(Math.sin(frame.facing) > 0 ? [...below, ...above] : [...above, ...below]), { x: room.l - half - 6, y }, { x: room.r + half + 6, y }];
      const lies = (p: Vec): Room => ({ l: p.x - half, r: p.x + half, t: p.y - 9, b: p.y + 9 });
      const others = bodies.flat().filter((all) => all !== own).flat();
      const nearest = (p: Vec, all: Room[]) => Math.min(...all.map((room) => between(lies(p), room)));
      const middling = (p: Vec, all: Room[]) => Math.min(...all.map((room) => between({ l: p.x, r: p.x, t: p.y, b: p.y }, room)));
      const shown = ({ l, r, t, b }: Room) => l >= 4 && r <= wide - 4 && t >= 4 && b <= high - 4;
      const open = () => spots.filter((p) => shown(lies(p)) && !touches(lies(p), story) && taken.every((other) => !touches(lies(p), other)) && nearest(p, own) < nearest(p, others));
      const free = open().filter((p) => middling(p, own) < middling(p, others));
      const over = (p: Vec, all: Room[]) => all.filter((other) => touches(lies(p), other)).length;
      const hidden = (p: Vec) => over(p, arrows) + (faint(lies(p)) ? 2 : 0);
      const put = (at: Vec, tie?: Vec[]) => {
        taken.push(lies(at));
        written.push(lies(at));
        names.push({ side, name, at, room: lies(at), tie });
      };
      const [spot] = free.sort((a, b) => hidden(a) - hidden(b));
      if (spot) {
        put(spot);
        continue;
      }
      hemmed.push({ size: frame.width * frame.depth, put: () => {
        const full = [story, ...taken], clear = (room: Room) => full.every((other) => !touches(room, other));
        const tied = own.flatMap(({ l, r, t, b }) => {
          const end = point((l + r) / 2, (t + b) / 2);
          return TIES.map((by) => {
            const p = add(end, by), start = point(p.x + Math.max(-half, Math.min(half, -by.x)), p.y - Math.sign(by.y) * 9);
            return { p, tie: [start, end] };
          });
        }).filter(({ p, tie: [a, b] }) => shown(lies(p)) && clear(lies(p)) && ties.every(([c, d]) => !meets(a, b, c, d) && !cuts(c, d, lies(p))) && written.every((other) => !cuts(a, b, other)));
        const long = ({ p, tie: [a, b] }: { p: Vec; tie: Vec[] }) => apart(a, b) + (nearest(p, others) < 12 ? 30 : 0) + 30 * over(p, arrows) + (faint(lies(p)) ? 50 : 0) + 25 * others.filter((other) => cuts(a, b, other)).length;
        const [best] = tied.sort((a, b) => long(a) - long(b));
        if (best && long(best) <= FAR) {
          ties.push(best.tie);
          return put(best.p, best.tie);
        }
        // Better touching his men and near another's than nowhere.
        const [last] = open().sort((a, b) => hidden(a) - hidden(b));
        if (last) put(last);
      } });
    }
    // Only when everybody else has his name, so that none of these takes a place that belongs to somebody nearer. The biggest choose first.
    for (const { put } of hemmed.sort((a, b) => b.size - a.size)) put();
    return names;
  }

  /** Where the title of an army stands: behind it, or else at one of its sides. */
  private titleSpot(own: Room[], others: Room[], full: Room[], arrows: Room[], name: string): { at: Vec; room: Room } | undefined {
    const { on } = this;
    if (!own.length || !others.length) return undefined;
    on.save();
    Object.assign(on, TITLE);
    const half = on.measureText(name.toUpperCase()).width / 2 + 6;
    on.restore();
    const { l, r, t, b } = whole(together(own, 70)), away = whole(others), [x, y] = [(l + r) / 2, (t + b) / 2], below = y > (away.t + away.b) / 2;
    const rows = [34, 52, 70].flatMap((by) => [0, -0.3, 0.3].map((share) => point(x + share * (r - l), below ? b + by : t - by)));
    const { clientWidth: wide, clientHeight: high } = on.canvas;
    const open = [...rows, point(l - half - 30, y), point(r + half + 30, y), point(l - half - 30, below ? b : t), point(r + half + 30, below ? b : t)]
      .map((at) => ({ at, room: { l: at.x - half, r: at.x + half, t: at.y - 10, b: at.y + 10 } }))
      .filter(({ room }) => room.l >= 8 && room.r <= wide - 8 && room.t >= 60 && room.b <= high - 84 && full.every((other) => !touches(room, other)) && Math.min(...own.map((other) => between(room, other))) < 90);
    return open.find(({ room }) => arrows.every((other) => !touches(room, other))) ?? open[0];
  }

  /** Marks that would cover each other become one, for the first of them to happen. */
  private sparse(meetings: Meeting[]) {
    const kept: Meeting[] = [];
    for (const m of meetings) if (kept.every(({ at }) => apart(at, m.at) > 60 * this.hand.metres)) kept.push(m);
    return kept;
  }

  /** Where those in hand may set up. Past it, a drag becomes a march. */
  private edge({ min, max }: Zone) {
    this.path([{ x: min.x, y: min.y }, { x: min.x, y: max.y }, { x: max.x, y: max.y }, { x: max.x, y: min.y }], true);
    Object.assign(this.on, { strokeStyle: LOOK.ink, fillStyle: LOOK.ink, lineWidth: 1, globalAlpha: 0.05 });
    this.on.fill();
    this.on.globalAlpha = 0.45;
    this.on.stroke();
  }

  private grown(b: Block, pixels: number): Block {
    const by = 2 * pixels * this.hand.metres;
    return { ...b, width: b.width + by, depth: b.depth + by };
  }

  private path(points: Vec[], closed = false) {
    this.on.beginPath();
    points.forEach((p, i) => {
      const { x, y } = this.field.toScreen(p);
      if (i) this.on.lineTo(x, y); else this.on.moveTo(x, y);
    });
    if (closed) this.on.closePath();
  }

  private outline(b: Block, ink: string, thick: number, alpha: number) {
    this.path(corners(b), true);
    Object.assign(this.on, { strokeStyle: ink, lineWidth: thick, globalAlpha: alpha, lineJoin: "miter" });
    this.on.stroke();
  }

  /** A front that waits at the end of a march. */
  private formed(b: Block, strong: number) {
    const [l, r] = corners(b);
    this.outline(b, this.inks[0], 1.2, 0.8 * strong);
    this.path([l, r]);
    Object.assign(this.on, { lineWidth: 4, globalAlpha: strong });
    this.on.stroke();
  }

  private ghost(b: Block, ink: string, alpha = 1) {
    this.path(corners(b), true);
    Object.assign(this.on, { fillStyle: ink, globalAlpha: 0.2 * alpha });
    this.on.fill();
    const [l, r] = corners(b);
    this.path([l!, r!]);
    Object.assign(this.on, { strokeStyle: ink, lineWidth: 2, globalAlpha: 0.7 * alpha });
    this.on.stroke();
  }

  /** The stroke that lays out a front, with a mark on the side they will face. */
  private front(a: Vec, b: Vec) {
    const { on, field, hand: { metres } } = this;
    const facing = this.hand.facing(a, b), middle = add(a, minus(b, a), 0.5);
    const mark = [-9, 0, 9].map((x) => add(add(middle, heading(facing - Math.PI / 2), x * metres), heading(facing), (x ? 7 : 16) * metres));
    for (const line of apart(a, b) > 14 * metres ? [[a, b], mark] : []) {
      this.path(line);
      Object.assign(on, { strokeStyle: LOOK.ink, lineWidth: 2, globalAlpha: 0.9, lineCap: "round", lineJoin: "round" });
      on.stroke();
    }
    const { x, y } = field.toScreen(a);
    on.beginPath();
    on.arc(x, y, 3.5, 0, 7);
    Object.assign(on, { fillStyle: LOOK.ink, globalAlpha: 0.9 });
    on.fill();
  }

  private track(points: Vec[], ink: string, alpha: number) {
    this.path(points);
    Object.assign(this.on, { strokeStyle: ink, lineWidth: 1.6, globalAlpha: alpha, lineCap: "round" });
    this.on.setLineDash([0.1, 6]);
    this.on.stroke();
    this.on.setLineDash([]);
  }

  /** A brush stroke that swells towards the head, as on an old campaign map. */
  private arrow(line: Vec[], ink: string, alpha: number, thick: number, hollow = false, walked = Infinity) {
    const { on } = this;
    const pts = rounded(line.map((p) => this.field.toScreen(p)));
    const far = [0];
    for (let i = 1; i < pts.length; i++) far.push(far[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const total = far.at(-1)!;
    const head = Math.min(thick * 2.2, total * 0.6);
    const neck = pts.filter((_, i) => far[i] <= total - head);
    if (neck.length < 2) neck.push(pts.at(-1)!);
    const way = (i: number) => {
      const [a, b] = [neck[Math.max(0, i - 1)], neck[Math.min(neck.length - 1, i + 1)]];
      const size = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return { x: (b.x - a.x) / size, y: (b.y - a.y) / size };
    };
    const edge = (side: number) => neck.map((p, i) => {
      const w = way(i);
      const half = (thick * (0.3 + 0.7 * (i / (neck.length - 1)))) / 2;
      return { x: p.x - w.y * half * side, y: p.y + w.x * half * side };
    });
    const [left, right] = [edge(1), edge(-1)];
    if (walked < total - head) {
      const part = neck.filter((_, i) => far[i] <= walked).length;
      if (part < 2) return;
      on.beginPath();
      for (const p of [...left.slice(0, part), ...right.slice(0, part).reverse()]) on.lineTo(p.x, p.y);
      Object.assign(on, { fillStyle: ink, globalAlpha: alpha });
      return on.fill();
    }
    const base = neck.at(-1)!;
    const tip = pts.at(-1)!;
    const size = Math.hypot(tip.x - base.x, tip.y - base.y) || 1;
    const n = { x: (tip.x - base.x) / size, y: (tip.y - base.y) / size };
    const barb = (side: number) => ({
      x: base.x - n.x * thick * 0.35 - n.y * thick * 1.25 * side, y: base.y - n.y * thick * 0.35 + n.x * thick * 1.25 * side,
    });
    on.beginPath();
    for (const p of [...left, barb(1), tip, barb(-1), ...right.reverse()]) on.lineTo(p.x, p.y);
    on.closePath();
    Object.assign(on, { fillStyle: hollow ? LOOK.paper : ink, globalAlpha: alpha, strokeStyle: hollow ? ink : LOOK.paper, lineWidth: hollow ? 3 : 1.4, lineJoin: "round" });
    on.stroke();
    on.fill();
  }

  private stub(b: Block, tip: Vec, strong: boolean) {
    this.arrow([add(b.at, heading(b.facing), b.depth / 2 + 5 * this.hand.metres), tip], this.inks[0], strong ? 0.95 : 0.55, 6);
  }

  /** Everything within reach of those who hold: one stain, so that units side by side do not darken each other. */
  private rings(held: [Block, number][]) {
    if (!held.length) return;
    this.on.beginPath();
    for (const [b, reach] of held) {
      const points = corners(b).flatMap((corner, i) => {
        const from = b.facing + Math.PI / 2 - (i * Math.PI) / 2;
        return [0, 1, 2, 3, 4, 5, 6].map((k) => add(corner, heading(from - (k * Math.PI) / 12), reach));
      });
      points.map((p) => this.field.toScreen(p)).forEach(({ x, y }, i) => (i ? this.on.lineTo(x, y) : this.on.moveTo(x, y)));
      this.on.closePath();
    }
    Object.assign(this.on, { fillStyle: this.inks[0], globalAlpha: 0.09 });
    this.on.fill();
  }

  /** The unit a general rides with. */
  private star(at: Vec, ink: string) {
    const { on } = this, { x, y } = this.field.toScreen(at);
    on.beginPath();
    on.arc(x, y, STAR, 0, 7);
    Object.assign(on, { fillStyle: ink, strokeStyle: LOOK.paper, lineWidth: 1.6, globalAlpha: 1 });
    on.fill();
    on.stroke();
    on.beginPath();
    for (let i = 0; i < 10; i++) {
      const far = STAR * (i % 2 ? 0.3 : 0.74), turned = (i * Math.PI) / 5 - Math.PI / 2;
      on.lineTo(x + far * Math.cos(turned), y + far * Math.sin(turned));
    }
    on.closePath();
    on.fillStyle = LOOK.paper;
    on.fill();
  }

  /** Where two meet. Beside it stand the time and, for those in question, whom they meet, as far as other words leave room. */
  private clash({ at, seconds, units, shunned }: Meeting, others: string[], full: Room[]) {
    const { on } = this;
    const { x, y } = this.field.toScreen(at);
    const r = 6;
    Object.assign(on, { lineCap: "round", globalAlpha: 1 });
    for (const [ink, thick] of [[LOOK.paper, 6], [LOOK.ink, 2.2]] as const) {
      Object.assign(on, { strokeStyle: ink, lineWidth: thick });
      on.beginPath();
      on.moveTo(x - r, y - r); on.lineTo(x + r, y + r);
      on.moveTo(x + r, y - r); on.lineTo(x - r, y + r);
      on.stroke();
    }
    const whom = others.length === 1 && units.length > 1 ? this.hand.named(others[0]) : undefined;
    const time = clock(seconds);
    Object.assign(on, { font: `500 14px ${LOOK.figures}`, letterSpacing: "0px", textAlign: "left", textBaseline: "middle", strokeStyle: LOOK.paper, lineWidth: 4, fillStyle: LOOK.ink });
    for (const words of whom ? [`${shunned ? "avoid" : "meet"} ${called(whom)}, ${time}`, time] : [time]) {
      const half = on.measureText(words).width / 2;
      const room = [point(x + 12 + half, y), point(x - 12 - half, y), point(x, y + 20), point(x, y - 20)].map((p) => roomAt(p, half, 8))
        .find((room) => room.l >= 4 && room.r <= on.canvas.clientWidth - 4 && full.every((other) => !touches(room, other)));
      if (!room) continue;
      full.push(room);
      on.strokeText(words, room.l, room.t + 8);
      on.fillText(words, room.l, room.t + 8);
      return;
    }
  }

  private boxed(a: Vec, b: Vec) {
    const [p, q] = [this.field.toScreen(a), this.field.toScreen(b)];
    const size = minus(q, p);
    Object.assign(this.on, { strokeStyle: LOOK.ink, fillStyle: LOOK.ink, lineWidth: 1.2 });
    this.on.globalAlpha = 0.06;
    this.on.fillRect(p.x, p.y, size.x, size.y);
    this.on.globalAlpha = 0.7;
    this.on.strokeRect(p.x, p.y, size.x, size.y);
  }
}

/** A rectangle of the page. */
type Room = { l: number; r: number; t: number; b: number };
/** A name, its middle on the page, and the hair that ties it to its men if it cannot stand beside them. */
type Lettering = { side: number; name: string; at: Vec; room: Room; tie?: Vec[]; title?: true };
/** The letters of an army's title. */
const TITLE = { font: `600 14px ${LOOK.figures}`, letterSpacing: "2.5px" };
/** Pixels from the middle of a general's star to its rim. */
const STAR = 9;
/** Pixels from where men are sent within which the enemy matters to them. */
const NEARBY = 110;
/** How long a tie may be, in pixels, counting more for every arrow the name covers and every body the tie crosses. Longer ones confuse more than they tell. */
const FAR = 180;
/** Where a name may stand from the men it is tied to, in pixels. */
const TIES = [40, 60, 80, 100, 120, 140, 170, 200].flatMap((far) => Array.from({ length: 24 }, (_, i) => point(far * Math.cos((i * Math.PI) / 12), far * Math.sin((i * Math.PI) / 12))));
const meets = (a: Vec, b: Vec, c: Vec, d: Vec) => {
  const side = (p: Vec, q: Vec, r: Vec) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
};
const cuts = (a: Vec, b: Vec, { l, r, t, b: low }: Room) => meets(a, b, point(l, t), point(r, low)) || meets(a, b, point(r, t), point(l, low));
const roomOf = (points: Vec[]): Room => ({
  l: Math.min(...points.map((p) => p.x)), r: Math.max(...points.map((p) => p.x)), t: Math.min(...points.map((p) => p.y)), b: Math.max(...points.map((p) => p.y)),
});
const whole = (rooms: Room[]) => roomOf(rooms.flatMap(({ l, r, t, b }) => [point(l, t), point(r, b)]));
const between = (a: Room, b: Room) => Math.hypot(Math.max(0, a.l - b.r, b.l - a.r), Math.max(0, a.t - b.b, b.t - a.b));
const touches = (a: Room, b: Room) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

/** The stroke starts at the edge of the body, so that it does not cover the men. */
const leaving = (body: Block, path: Vec[]): Vec[] => {
  const line = [body.at, ...path];
  while (line.length > 2 && inside(line[1], body)) line.shift();
  let [from, to] = line;
  if (!inside(from, body) || inside(to, body)) return line;
  for (let i = 0; i < 12; i++) {
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    if (inside(mid, body)) from = mid; else to = mid;
  }
  return [to, ...line.slice(1)];
};

/** Bends are eased only close to the corner, so that the stroke stays on the way the unit will really walk. */
const EASE = 16;
const rounded = (line: Vec[]): Vec[] => {
  const pts = [line[0]];
  for (let i = 1; i < line.length - 1; i++) {
    const corner = line[i];
    const beside = (other: Vec) => {
      const far = apart(corner, other) || 1;
      return add(corner, minus(other, corner), Math.min(EASE / far, 0.5));
    };
    const [a, b] = [beside(line[i - 1]), beside(line[i + 1])];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      pts.push({
        x: a.x * (1 - t) ** 2 + 2 * corner.x * t * (1 - t) + b.x * t ** 2,
        y: a.y * (1 - t) ** 2 + 2 * corner.y * t * (1 - t) + b.y * t ** 2,
      });
    }
  }
  pts.push(line.at(-1)!);
  const fine = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3));
    for (let k = 1; k <= steps; k++) fine.push({ x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps });
  }
  return fine;
};

const roomAt = ({ x, y }: Vec, wide: number, high: number): Room => ({ l: x - wide, r: x + wide, t: y - high, b: y + high });

/** The most bodies of a line that still stand together. In the middle of a battle a line may have parted, and its name belongs beside men. */
function together(all: Room[], reach = 40): Room[] {
  const parts: Room[][] = [];
  for (const room of all) {
    const near = parts.filter((part) => part.some((other) => between(room, other) < reach));
    parts.splice(0, parts.length, ...parts.filter((part) => !near.includes(part)), [...near.flat(), room]);
  }
  return parts.reduce((a, b) => (b.length > a.length ? b : a));
}
