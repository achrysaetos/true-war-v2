import type { Chronicle } from "./chronicle.ts";
import type { Director } from "./director.ts";
import { beside } from "./lettering.ts";
import { clamp, lerp } from "./math.ts";
import type { UnitMoment } from "./footage.ts";
import type { BattleStage } from "./stage.ts";
import type { Tiding } from "./tidings.ts";

/** Metres of field in view from which names stand beside their men as on a map, and fully at the second. Nearer than that they stand over the men's heads. */
const FROM = 40, FULL = 55;
/** Pixels that half a letter and half a line take, and lines a name may stand farther from its men where others stand close behind and before them. */
const LETTER = 4, LINE = 10, LINES = 3;
/** The sides of its men on which a name may stand, the first that is free: behind, before, west, east, and the corners between. */
const WAYS = [[0, 1], [0, -1], [-1, 0], [1, 0], [-0.7, 0.7], [0.7, 0.7], [-0.7, -0.7], [0.7, -0.7]].map(([x, y]) => ({ x, y }));
/** Metres from the middle of a wing to its nearest men from which it counts as parted. */
const GAP = 60;
/** Seconds of film for which a line stands, and what news must weigh to be told while the viewer holds the camera. */
const STANDS = 5.5, GREAT = 0.93;
/** Metres over the ground at which a name stands above men on foot and riders, and pixels it keeps from the edge of the page. */
const HEADS = 2.1, RIDERS = 2.9, EDGE = 14;
/** How far from what the camera looks at, for each metre of field in view, men are still named in a close picture. */
const BY = 0.9;
/** Pixels at the bottom of the page that belong to the time line and the buttons. */
const FOOT = 96;

const PAPER = "#f7f3ea", INK = "#2e2622";
const SERIF = `"Libre Caslon Text", Georgia, serif`;

/** The line of news at the top, and the names of the wings lettered on the field as on a map. */
export class Captions {
  private readonly line = document.createElement("p");
  private readonly labels = document.createElement("div");
  private names: HTMLElement[] = [];
  /** On which side of its men each wing's name stands, as in `WAYS`. */
  private readonly stands = new Map<number, number>();
  /** The unit beside which the name of a parted wing stands. */
  private readonly parted = new Map<number, number>();
  /** Where the names over men's heads hang on the page, so that they follow them gently. */
  private readonly hung = new Map<number, [number, number]>();
  private readonly person = document.createElement("span");
  private rec?: Chronicle;
  private news: readonly Tiding[] = [];
  private was = 0;
  /** Seconds of film, and when the present line came up. */
  private clock = 0;
  private heard = -Infinity;

  private readonly inks: [string, string];

  constructor(host: HTMLElement, inks: [string, string]) {
    this.inks = inks;
    const halo = `0 0 3px ${PAPER}, 0 0 3px ${PAPER}, 0 0 8px ${PAPER}`;
    this.line.setAttribute("role", "status");
    this.line.style.cssText = `position:absolute;left:50%;top:8%;width:max-content;max-width:calc(100% - 24px);box-sizing:border-box;transform:translateX(-50%);margin:0;padding:10px 56px;background:radial-gradient(closest-side,${PAPER}e6 35%,${PAPER}00);text-align:center;font:italic 400 clamp(20px,2.4vw,28px)/1.2 ${SERIF};font-variant-ligatures:no-common-ligatures;color:${INK};text-shadow:${halo};opacity:0;transition:opacity .9s;pointer-events:none`;
    this.labels.setAttribute("aria-hidden", "true");
    this.labels.style.cssText = `position:absolute;inset:0;overflow:hidden;pointer-events:none;font:italic 400 15px ${SERIF};font-variant-ligatures:no-common-ligatures;text-shadow:${halo}`;
    host.append(this.labels, this.line);
  }

  follow(rec: Chronicle, news: readonly Tiding[]): void {
    this.rec = rec;
    this.news = news;
    this.was = 0;
    this.stands.clear();
    this.parted.clear();
    this.names = rec.roster.divisions.map((d) => Object.assign(document.createElement("span"), { textContent: d.name }));
    this.names.forEach((n, i) => (n.style.cssText = `position:absolute;left:0;top:0;white-space:nowrap;opacity:0;transition:opacity .6s;color:${this.inks[rec.roster.divisions[i].side]}`));
    this.person.style.cssText = `position:absolute;left:0;top:0;white-space:nowrap;opacity:0;transition:opacity .6s;font-size:19px;color:${INK}`;
    this.labels.replaceChildren(...this.names, this.person);
    this.quiet();
  }
  /** Takes the words away, as when the battle is over or the map lies open for planning. */
  clear(): void {
    this.quiet();
    this.labels.style.opacity = "0";
  }
  private quiet(): void {
    this.line.style.opacity = "0";
    this.heard = -Infinity;
  }

  draw(second: number, dt: number, stage: BattleStage, director: Director | null): void {
    const { rec } = this;
    if (!rec) return;
    this.tell(second, dt, director);
    if (stage.across() > (FROM + FULL) / 2) this.letter(rec, second, stage), (this.person.style.opacity = "0");
    else this.over(rec, second, stage, director);
  }

  /** The line of news. The director says what is told, once its picture is there. Without one only great news is, when it happens. */
  tell(second: number, dt: number, director: Director | null): void {
    this.clock += dt;
    if (Math.abs(second - this.was) > 40 || second < this.was) (this.was = second), this.quiet();
    this.speak(second, director);
    this.was = second;
  }

  private speak(second: number, director: Director | null): void {
    if (this.clock > this.heard + STANDS) this.line.style.opacity = "0";
    const tps = this.rec!.roster.ticks_per_second, n = director ? director.says(second) : this.news.findLast((o) => o.weight >= GREAT && o.tick > this.was * tps && o.tick <= second * tps);
    if (!n) return;
    this.line.textContent = n.title;
    this.line.style.opacity = "1";
    this.heard = this.clock;
  }

  /** Beside the men a name hangs over the heads of the nearest of each side, and the general's own over his. */
  private over(rec: Chronicle, second: number, stage: BattleStage, director: Director | null): void {
    const row = rec.units[Math.floor(second)], { x, y } = stage.camera.now, { divisions, units, kinds } = rec.roster, across = stage.canvas.clientWidth, reach = stage.across() * BY, sight = stage.sight(), shown = new Set<number>();
    this.labels.style.opacity = "1";
    const he = director?.beside, stands = he && director.man(he.man), his = stands && sight(stands.x, stands.y, RIDERS), taken: [number, number, number][] = [];
    // the line that brings him in names him already
    this.person.style.opacity = his && !(this.line.style.opacity === "1" && this.line.textContent!.includes(he.name)) ? "1" : "0";
    if (his) {
      this.person.textContent = he.name;
      this.person.style.transform = `translate(${his[0].toFixed(1)}px, ${his[1].toFixed(1)}px) translate(-50%, -100%)`;
      taken.push([his[0], his[1], he.name.length * LETTER + 10]);
    }
    for (const side of [0, 1]) {
      const near = (row ?? []).filter((u) => units[u.unit].side === side && u.standing + u.running > 5).map((u) => {
        const c = Math.cos(u.facing), s = Math.sin(u.facing), dx = x - u.x, dy = y - u.y, along = clamp(dx * c - dy * s, 2 - u.width / 2, u.width / 2 - 2), deep = clamp(dx * s + dy * c, 1 - u.depth / 2, u.depth / 2 - 1), at = { x: u.x + along * c + deep * s, y: u.y - along * s + deep * c };
        return { u, at, off: Math.hypot(at.x - x, at.y - y) };
      }).sort((a, b) => a.off - b.off)[0];
      if (!near || near.off > reach) continue;
      const { u } = near, i = units[u.unit].division, half = divisions[i].name.length * LETTER + EDGE, up = kinds[units[u.unit].kind].mounted ? RIDERS : HEADS, here = sight(near.at.x, near.at.y, up);
      if (!here || here[0] < 0 || here[0] > across) continue;
      // over the last of the ranks behind him, where there are no faces to cover
      const c = (Math.cos(u.facing) * u.width) / 2, s = (Math.sin(u.facing) * u.width) / 2, p = (Math.sin(u.facing) * u.depth) / 2, q = (Math.cos(u.facing) * u.depth) / 2;
      const at: [number, number] = [here[0], [[1, 1], [1, -1], [-1, 1], [-1, -1]].reduce((top, [k, l]) => Math.min(top, sight(u.x + c * k + p * l, u.y - s * k + q * l, up)?.[1] ?? top), here[1]) - 4];
      const was = this.hung.get(i), px = clamp(at[0], half, across - half), way = was && Math.hypot(was[0] - px, was[1] - at[1]) < across / 3 ? 0.06 : 1, spot: [number, number] = was ? [lerp(was[0], px, way), lerp(was[1], at[1], way)] : [px, at[1]];
      this.hung.set(i, spot);
      if (taken.some(([tx, ty, tw]) => Math.abs(tx - spot[0]) < tw + half && Math.abs(ty - spot[1]) < 26) || (this.line.style.opacity === "1" && spot[1] < this.line.offsetTop + this.line.offsetHeight + 12)) continue;
      taken.push([...spot, half]);
      shown.add(i);
      this.names[i].style.transform = `translate(${spot[0].toFixed(1)}px, ${spot[1].toFixed(1)}px) translate(-50%, -100%)`;
    }
    this.names.forEach((n, i) => ((n.style.opacity = shown.has(i) ? "1" : "0"), shown.has(i) || this.hung.delete(i)));
  }

  private letter(rec: Chronicle, second: number, stage: BattleStage): void {
    const strength = clamp((stage.across() - FROM) / (FULL - FROM)), last = rec.units[Math.floor(second)], next = rec.units[Math.floor(second) + 1] ?? last;
    this.labels.style.opacity = String(strength);
    if (!strength || !last) return;
    const mix = second % 1, now = last.map((u, i) => ({ ...u, x: lerp(u.x, next[i].x, mix), y: lerp(u.y, next[i].y, mix) })), sight = stage.sight(), scale = stage.across() / stage.canvas.clientWidth, { divisions, units } = rec.roster;
    const places = divisions.flatMap((d, i) => {
      const away = Math.cos(rec.units[0][d.first].facing) > 0 ? -1 : 1, mine = now.slice(d.first, d.first + d.units).filter((u) => !u.broken && u.standing), men = mine.reduce((n, u) => n + u.standing, 0);
      // a name belongs to a body of men, and goes when there no longer is one
      if (men < 0.3 * units.slice(d.first, d.first + d.units).reduce((n, u) => n + u.count, 0)) return [];
      const mean = (of: "x" | "y"): number => mine.reduce((n, u) => n + u[of] * u.standing, 0) / men;
      // a wing that has parted is named beside one of its bodies, not over whoever stands in the gap
      const [mx, my] = [mean("x"), mean("y")], gap = (u: UnitMoment): number => Math.hypot(u.x - mx, u.y - my) - Math.max(u.width, u.depth) / 2, nearest = mine.reduce((a, b) => (gap(b) < gap(a) ? b : a));
      const parted = gap(nearest) > GAP ? mine.find((u) => u.unit === this.parted.get(i)) ?? nearest : undefined;
      parted ? this.parted.set(i, parted.unit) : this.parted.delete(i);
      const half = { x: (d.name.length * LETTER + 6) * scale, y: LINE * scale * 0.7 };
      const own = parted ? [parted] : mine, others = now.filter((u) => (u.unit < d.first || u.unit >= d.first + d.units) && u.standing && !u.broken);
      const spot = (way: number, slack = 0) => beside(parted ?? { x: mx, y: my }, half, { x: WAYS[way].x, y: WAYS[way].y * away }, own, others, { clear: 4 + 3 * scale, far: LINES * 2 * LINE * scale, slack });
      // it stays where it is until that is covered or another body is clearly nearer, so that it never flickers between two places
      const stood = this.stands.get(i);
      let place = stood ?? 0, at = stood === undefined ? undefined : spot(stood, LINE * scale);
      for (let way = 0; !at && way < WAYS.length; way++) at = spot((place = way));
      if (!at) return [];
      this.stands.set(i, place);
      const seen = sight(at.x, at.y);
      return seen ? [{ i, men, seen }] : [];
    });
    const words = Number(this.line.style.opacity) ? this.line : null, top = words ? words.offsetTop : 0, told = words ? Math.min(words.offsetWidth, words.textContent!.length * 13) / 2 + 10 : 0, across = stage.canvas.clientWidth, middle = across / 2;
    const taken: [number, number, number][] = [], shown = new Set<number>();
    for (const { i, seen: [at, y] } of places.sort((a, b) => b.men - a.men)) {
      const half = divisions[i].name.length * LETTER + 6, x = clamp(at, half, across - half);
      // a name that would leave the picture moves in a little, and one that would have to move far is not shown
      if (Math.abs(x - at) > half * 0.8 || y < 10 || y > stage.canvas.clientHeight - FOOT) continue;
      if (words && y > top - 12 && y < top + words.offsetHeight + 14 && Math.abs(x - middle) < told + half) continue;
      if (taken.some(([tx, ty, tw]) => Math.abs(tx - x) < tw + half && Math.abs(ty - y) < 20)) continue;
      taken.push([x, y, half]);
      shown.add(i);
      this.names[i].style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
    this.names.forEach((n, i) => (n.style.opacity = shown.has(i) ? "1" : "0"));
  }

  dispose(): void {
    this.line.remove();
    this.labels.remove();
  }
}
