import { corners, layout } from "../shared/formation.ts";
import { handheld } from "../shared/handheld.ts";
import type { Part, Scenario, Vec } from "../shared/types.ts";

/** How many times the map may grow while planning. */
const MOST = 10;
/** The same when a part of the field is shown by itself. */
const NEAR = 3;

/** Pixels kept free for the title and the buttons, above and below the map. */
const ROOM = { title: 76, bar: 84 }, SIDE = 16;
/** On a phone held upright the line of advice stands above the buttons. One held sideways has no height to spare. */
const UPRIGHT = { title: 56, bar: 124 }, SIDEWAYS = { title: 44, bar: 72 };
const rims = (page: Vec) => (!handheld(page) ? ROOM : page.x > page.y ? SIDEWAYS : UPRIGHT);
/** On a phone the armies are drawn as large as the page allows, with this share of the field's size round them to march in. */
const MARCH = 0.07;
/** Pixels to a metre at which all of a field fits between them, and the place on the page of its middle. */
export function whole(page: Vec, field: Vec): Fit {
  const { title, bar } = rims(page);
  return { scale: Math.min((page.x - SIDE * 2) / field.x, (page.y - title - bar) / field.y), middle: { x: page.x / 2, y: (page.y + title - bar) / 2 } };
}
type Fit = { scale: number; middle: Vec };

/** Pixels round every man that his name may take. Most names need the wide berth, which they get where the map can move without growing smaller. */
const NAME = { x: 40, y: 26 }, WIDE = { x: 110, y: 26 };
/** The map is never drawn smaller than this share of its size to make way for words. */
const LEAST = 0.7;

/**
 * The same, but with everyone clear of the words in the upper left corner. The map moves to the right or down as little as it
 * must, and shrinks only when that is not enough. `places` are metres from the middle of the field, y up.
 */
export function beside(page: Vec, field: Vec, words: Vec, places: Vec[]): Fit {
  const all = whole(page, field);
  for (const { share, name } of [{ share: 1, name: WIDE }, ...Array.from({ length: 1 + Math.round((1 - LEAST) / 0.02) }, (_, i) => ({ share: 1 - i * 0.02, name: NAME }))]) {
    const scale = all.scale * share, room = { x: page.x - SIDE - (field.x * scale) / 2, y: page.y - rims(page).bar - (field.y * scale) / 2 };
    const start = { x: Math.min(all.middle.x, room.x), y: Math.min(all.middle.y, room.y) };
    const hidden = (by: Vec) => places.filter((p) => start.x + by.x + p.x * scale < words.x + name.x && start.y + by.y - p.y * scale < words.y + name.y);
    const reach = (axis: "x" | "y") => {
      const by = { x: 0, y: 0 };
      for (let under = hidden(by); under.length; under = hidden(by)) {
        by[axis] += axis === "x" ? words.x + name.x - (start.x + by.x) - Math.min(...under.map((p) => p.x * scale)) + 0.01
          : words.y + name.y - (start.y + by.y) + Math.max(...under.map((p) => p.y * scale)) + 0.01;
      }
      return by;
    };
    const ways = [reach("x"), reach("y")].filter((by) => start.x + by.x <= room.x + 0.5 && start.y + by.y <= room.y + 0.5);
    const [least] = ways.sort((a, b) => a.x + a.y - b.x - b.y);
    if (least) return { scale, middle: { x: start.x + least.x, y: start.y + least.y } };
  }
  return all;
}

/** The corners of everyone as both armies are drawn up, in metres from the middle of the field. */
export const drawnUp = ({ armies, units, ground }: Scenario): Vec[] => armies.flatMap(({ plan }) => plan).flatMap(({ unit, start }) =>
  corners(start, layout(units.find((u) => u.id === unit)!, start.width).depth).map((p) => ({ x: p.x - ground.width / 2, y: p.y - ground.height / 2 })));

/** Both armies with room round them, in metres from the middle of the field. */
function round(field: Vec, men: Vec[]): { size: Vec; middle: Vec } {
  const [x, y] = (["x", "y"] as const).map((axis) => {
    const all = men.map((p) => p[axis]), edge = field[axis] / 2, by = field[axis] * MARCH;
    const [from, to] = [Math.max(-edge, Math.min(...all) - by), Math.min(edge, Math.max(...all) + by)];
    return { size: to - from, middle: (from + to) / 2 };
  });
  return { size: { x: x.size, y: y.size }, middle: { x: x.middle, y: y.middle } };
}

/** How the field is drawn when planning begins: all of it, or on a phone as much as both armies need. */
export function begins(page: Vec, field: Vec, men: Vec[], words: Vec = { x: 0, y: 0 }): Fit {
  if (!handheld(page) || !men.length) return whole(page, field);
  const { size, middle } = round(field, men), near = beside(page, size, words, men.map((p) => ({ x: p.x - middle.x, y: p.y - middle.y })));
  return { scale: near.scale, middle: { x: near.middle.x - middle.x * near.scale, y: near.middle.y + middle.y * near.scale } };
}

type View = { times: number; x: number; y: number };
const WHOLE: View = { times: 1, x: 0, y: 0 };

/**
 * Looking closer at the map: how large it is drawn, and how far it is shifted, in pixels of the page. What was drawn at `p`
 * is now at `p * times + shift`. It never shows more than the whole field did, unless the armies began further out to leave
 * room for words, and once all the way out it is exactly that.
 */
export class Closer {
  private readonly size: () => Vec;
  private readonly field: Vec;
  /** What the map keeps clear of and everyone it keeps clear, or what it shows in which part of the page. */
  private asked?: { words: Vec; men: Vec[] } | { places: Vec[]; part: Part };
  /** Where the player has moved the map, on a page of this size. */
  private moved?: { page: Vec; view: View };
  private known?: { page: Vec; fit: Fit; view: View };
  constructor(size: () => Vec, scenario: Scenario) {
    this.size = size;
    this.field = { x: scenario.ground.width, y: scenario.ground.height };
  }
  /** Where the map lies before the player moves it. */
  private get start(): { page: Vec; fit: Fit; view: View } {
    const page = this.size(), { known, asked, field } = this;
    if (known && same(known.page, page)) return known;
    const all = whole(page, field);
    if (!asked) return (this.known = { page, fit: all, view: WHOLE });
    if ("places" in asked) return (this.known = { page, fit: all, view: this.within(all, asked.places, asked.part) });
    if (!handheld(page)) return (this.known = { page, fit: beside(page, field, asked.words, asked.men), view: WHOLE });
    const near = begins(page, field, asked.men, asked.words), times = near.scale / all.scale;
    return (this.known = { page, fit: all, view: { times, x: near.middle.x - all.middle.x * times, y: near.middle.y - all.middle.y * times } });
  }
  private within({ scale, middle }: Fit, places: Vec[], part: Part): View {
    const on = places.map((p) => ({ x: middle.x + (p.x - this.field.x / 2) * scale, y: middle.y - (p.y - this.field.y / 2) * scale }));
    const [x, y] = (["x", "y"] as const).map((axis) => ({ from: Math.min(...on.map((p) => p[axis])), to: Math.max(...on.map((p) => p[axis])) }));
    const times = Math.max(0.3, Math.min(NEAR, (part.right - part.left) / (x.to - x.from), (part.bottom - part.top) / (y.to - y.from)));
    return { times, x: (part.left + part.right) / 2 - ((x.from + x.to) / 2) * times, y: (part.top + part.bottom) / 2 - ((y.from + y.to) / 2) * times };
  }
  private get view(): View {
    const { moved } = this;
    // A phone that is turned round begins anew.
    return moved && (same(moved.page, this.size()) || !handheld(moved.page)) ? moved.view : this.start.view;
  }
  /** Where the whole field is drawn, in pixels to a metre of the plan. */
  get fit(): Fit {
    return this.start.fit;
  }
  get times(): number {
    return this.view.times;
  }
  clearOf(words: Vec, men: Vec[]): void {
    this.asked = { words, men };
    this.known = undefined;
  }
  frame(places: Vec[], part: Part): void {
    this.asked = { places, part };
    this.known = undefined;
  }
  /** Kept inside the page, whose size may have changed since, or as far out of it as the map began. */
  get shift(): Vec {
    const page = this.size(), { view, start } = this;
    const inside = (axis: "x" | "y") => {
      const edge = page[axis] * (1 - view.times), from = start.view[axis];
      return Math.max(Math.min(0, edge, from), Math.min(Math.max(0, from), view[axis]));
    };
    return { x: inside("x"), y: inside("y") };
  }
  /** What is drawn at one place grows and goes to another, the same one when left out. */
  zoom(at: Vec, factor: number, to = at): void {
    const times = Math.min(MOST, Math.max(Math.min(1, this.start.view.times), this.times * factor)), { x, y } = this.shift, k = times / this.times;
    this.moved = { page: this.size(), view: { times, x: to.x - (at.x - x) * k, y: to.y - (at.y - y) * k } };
  }
  whole(): void {
    this.asked = this.moved = this.known = undefined;
  }
  /** Where a place on the page was when the whole field was in view, and where a place of that view is now. */
  back(p: Vec): Vec {
    const { x, y } = this.shift;
    return { x: (p.x - x) / this.times, y: (p.y - y) / this.times };
  }
  on(p: Vec): Vec {
    const { x, y } = this.shift;
    return { x: p.x * this.times + x, y: p.y * this.times + y };
  }
}
const same = (a: Vec, b: Vec) => a.x === b.x && a.y === b.y;
