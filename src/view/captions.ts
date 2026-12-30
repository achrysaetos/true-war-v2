import type { Chronicle } from "./chronicle.ts";
import type { Director } from "./director.ts";
import { clamp } from "./math.ts";
import type { UnitMoment } from "./footage.ts";
import type { BattleStage } from "./stage.ts";
import type { Tiding } from "./tidings.ts";

/** Names show when at least this many metres of field are in view, and fully at the second. */
const FROM = 120, FULL = 200;
/** Pixels that half a letter and half a line take, and lines a name may stand farther from its men where others stand close behind and before them. */
const LETTER = 4, LINE = 10, LINES = 3;
/** Metres from the middle of a wing to its nearest men from which it counts as parted. */
const GAP = 60;
/** What news must weigh to be told, seconds of film for which a line stands and before the next may come, and how much news may wait. */
const SPOKEN = 0.8, STANDS = 5.5, NEXT = 3.5, WAITING = 2;
/** Pixels at the bottom of the page that belong to the time line and the buttons. */
const FOOT = 96;
/** News of this weight does not wait until lesser words have had their time. */
const URGENT = 0.93;

const PAPER = "#f7f3ea", INK = "#2e2622";
const SERIF = `"Libre Caslon Text", Georgia, serif`;

/** The line of news at the top, and the names of the wings lettered on the field as on a map. */
export class Captions {
  private readonly line = document.createElement("p");
  private readonly labels = document.createElement("div");
  private names: HTMLElement[] = [];
  /** Which of the places round its men each wing's name stands in, first of all right behind them. */
  private readonly stands = new Map<number, number>();
  /** The unit beside which the name of a parted wing stands. */
  private readonly beside = new Map<number, number>();
  private rec?: Chronicle;
  private news: readonly Tiding[] = [];
  private waiting: Tiding[] = [];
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
    this.news = news.filter((n) => n.weight >= SPOKEN);
    this.waiting = [];
    this.was = 0;
    this.stands.clear();
    this.beside.clear();
    this.names = rec.roster.divisions.map((d) => Object.assign(document.createElement("span"), { textContent: d.name }));
    this.names.forEach((n, i) => (n.style.cssText = `position:absolute;left:0;top:0;white-space:nowrap;opacity:0;transition:opacity .6s;color:${this.inks[rec.roster.divisions[i].side]}`));
    this.labels.replaceChildren(...this.names);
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

  /** `director` holds words back until their picture is there. Without one, everything is told when it happens. */
  draw(second: number, dt: number, stage: BattleStage, director: Director | null): void {
    const { rec } = this;
    if (!rec) return;
    this.clock += dt;
    const tps = rec.roster.ticks_per_second;
    if (Math.abs(second - this.was) > 40 || second < this.was) (this.waiting = []), (this.was = second), this.quiet();
    this.waiting.push(...this.news.filter((n) => n.tick > this.was * tps && n.tick <= second * tps));
    this.was = second;
    this.speak(director);
    this.letter(rec, second, stage);
  }

  private speak(director: Director | null): void {
    if (this.clock > this.heard + STANDS) this.line.style.opacity = "0";
    const held = (n: Tiding): boolean => !!director?.coming(n.tick), urgent = this.waiting.some((n) => n.weight >= URGENT && !held(n));
    if (this.clock < this.heard + (urgent ? 2 : NEXT)) return;
    this.waiting = this.waiting.filter((n, i) => !director?.stale(n.tick) && !this.waiting.some((o, k) => k > i && n.about !== undefined && o.about === n.about && n.weight <= o.weight && !n.presents));
    while (this.waiting.length > WAITING) this.waiting.splice(this.waiting.reduce((low, n, i) => (n.weight < this.waiting[low].weight ? i : low), 0), 1);
    const at = this.waiting.findIndex((n) => !held(n) && (!urgent || n.weight >= URGENT));
    if (at < 0) return;
    const [{ title, tick }] = this.waiting.splice(at, 1);
    director?.heard(tick);
    this.line.textContent = title;
    this.line.style.opacity = "1";
    this.heard = this.clock;
  }

  private letter(rec: Chronicle, second: number, stage: BattleStage): void {
    const strength = clamp((stage.across() - FROM) / (FULL - FROM)), now = rec.units[Math.floor(second)], next = rec.units[Math.floor(second) + 1] ?? now;
    this.labels.style.opacity = String(strength);
    if (!strength || !now) return;
    const mix = second % 1, sight = stage.sight(), scale = stage.across() / stage.canvas.clientWidth, { divisions, units } = rec.roster;
    const places = divisions.flatMap((d, i) => {
      const away = d.side === 0 ? -1 : 1, mine = now.slice(d.first, d.first + d.units).filter((u) => !u.broken && u.standing), men = mine.reduce((n, u) => n + u.standing, 0);
      // a name belongs to a body of men, and goes when there no longer is one
      if (men < 0.3 * units.slice(d.first, d.first + d.units).reduce((n, u) => n + u.count, 0)) return [];
      const mean = (of: "x" | "y"): number => mine.reduce((n, u) => n + (u[of] + (next[u.unit][of] - u[of]) * mix) * u.standing, 0) / men;
      // a wing that has parted is named beside one of its bodies, not over whoever stands in the gap
      const [mx, my] = [mean("x"), mean("y")], gap = (u: UnitMoment): number => Math.hypot(u.x - mx, u.y - my) - Math.max(u.width, u.depth) / 2, nearest = mine.reduce((a, b) => (gap(b) < gap(a) ? b : a));
      const parted = gap(nearest) > GAP ? mine.find((u) => u.unit === this.beside.get(i)) ?? nearest : undefined, x = parted ? parted.x + (next[parted.unit].x - parted.x) * mix : mx;
      parted ? this.beside.set(i, parted.unit) : this.beside.delete(i);
      const near = mine.filter((u) => Math.abs(u.x - x) < u.width / 2 + 30), around = parted ? [parted] : near.length ? near : mine;
      const back = away * (Math.max(...around.map((u) => away * u.y + tall(u))) + 4 + LINE * scale), front = away * (Math.min(...around.map((u) => away * u.y - tall(u))) - 4 - LINE * scale), half = (d.name.length * LETTER + 6) * scale;
      const spots = [back, front, ...Array.from({ length: LINES }, (_, k) => [back + away * (k + 1) * 2 * LINE * scale, front - away * (k + 1) * 2 * LINE * scale]).flat()];
      const free = (at: number): boolean => !now.some((u) => (u.unit < d.first || u.unit >= d.first + d.units) && u.standing && !u.broken && Math.abs(u.x - x) < wide(u) + half && Math.abs(u.y - at) < tall(u) + LINE * scale * 0.7);
      // it stays where it is until that is covered, so that it never flickers between two places
      const stood = this.stands.get(i), place = stood !== undefined && free(spots[stood]) ? stood : spots.findIndex(free);
      if (place < 0) return [];
      this.stands.set(i, place);
      const seen = sight(x, spots[place]);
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

/** Half of what a unit covers from west to east. */
const wide = (u: UnitMoment): number => (u.width * Math.abs(Math.cos(u.facing)) + u.depth * Math.abs(Math.sin(u.facing))) / 2;
/** Half of what a unit covers from north to south, whichever way it faces. */
const tall = (u: UnitMoment): number => (u.depth * Math.abs(Math.cos(u.facing)) + u.width * Math.abs(Math.sin(u.facing))) / 2;
