import { corners, layout } from "../shared/formation.ts";
import type { Scenario, Vec } from "../shared/types.ts";

/** How many times the map may grow while planning. */
const MOST = 10;

/** Pixels kept free for the title and the buttons, above and below the map. */
const TITLE = 76, BAR = 84, SIDE = 16;
/** Pixels to a metre at which all of a field fits between them, and the place on the page of its middle. */
export function whole(page: Vec, field: Vec): Fit {
  return { scale: Math.min((page.x - SIDE * 2) / field.x, (page.y - TITLE - BAR) / field.y), middle: { x: page.x / 2, y: (page.y + TITLE - BAR) / 2 } };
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
    const scale = all.scale * share, room = { x: page.x - SIDE - (field.x * scale) / 2, y: page.y - BAR - (field.y * scale) / 2 };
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

/**
 * Looking closer at the map: how large it is drawn, and how far it is shifted, in pixels of the page. What was drawn at `p`
 * is now at `p * times + shift`. It never shows more than the whole field did, and once all the way out it is exactly that.
 */
export class Closer {
  times = 1;
  private x = 0;
  private y = 0;
  private readonly size: () => Vec;
  private words: Vec = { x: 0, y: 0 };
  private known?: { page: Vec; fit: Fit };
  private readonly field: Vec;
  private readonly places: Vec[];
  constructor(size: () => Vec, scenario: Scenario) {
    this.size = size;
    this.field = { x: scenario.ground.width, y: scenario.ground.height };
    this.places = drawnUp(scenario);
  }
  /** Where the whole field is drawn, in pixels to a metre of the plan. */
  get fit(): Fit {
    const page = this.size(), { known } = this;
    if (known?.page.x === page.x && known.page.y === page.y) return known.fit;
    const fit = beside(page, this.field, this.words, this.places);
    this.known = { page, fit };
    return fit;
  }
  clearOf(words: Vec): void {
    this.words = words;
    this.known = undefined;
  }
  /** Kept inside the page, whose size may have changed since. */
  get shift(): Vec {
    const { x, y } = this.size(), inside = (at: number, long: number) => Math.min(0, Math.max(long * (1 - this.times), at));
    return { x: inside(this.x, x), y: inside(this.y, y) };
  }
  /** What is drawn at one place grows and goes to another, the same one when left out. */
  zoom(at: Vec, factor: number, to = at): void {
    const times = Math.min(MOST, Math.max(1, this.times * factor)), { x, y } = this.shift, k = times / this.times;
    this.times = times;
    this.x = to.x - (at.x - x) * k;
    this.y = to.y - (at.y - y) * k;
  }
  whole(): void {
    this.times = 1;
    this.x = this.y = 0;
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
