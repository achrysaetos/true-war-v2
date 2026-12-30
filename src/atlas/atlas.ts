import "./atlas.css";
import { addressOf } from "../shared/led.ts";
import type { Ground, Scenario } from "../shared/types.ts";
import { h } from "./dom.ts";
import { between, lens, metres, project, smooth, type Lens, type View } from "./globe.ts";
import { crosses, Ink, type Box } from "./ink.ts";
import type { BattlePlace } from "./place.ts";
import { PLACES } from "./places.ts";
import { Relief } from "./relief.ts";

/** Seconds for the marches to be drawn, and for the fall from the atlas to a field. */
const MARCH = 15;
const FALL = 5.2;
const RISE = 3;
/** Seconds in which the sheet gives way to the field, at the least. */
const FADE = 0.7;
/** Milliseconds a pointer rests on a name before the atlas turns to that battle. */
const DWELL = 140;
/** Pixels that `src/view/field.ts` keeps free round the map of a plan. */
const FREE = { wide: 32, high: 160 };

/** Pixels at the left that something laid on the atlas covers. */
const LAID = 880;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Written under the name of a battle. */
const when = (s: Scenario) => s.date.match(/\d+ BC|AD \d+/)?.[0] ?? s.date;
const count = (n: number) => n.toLocaleString("en-US");

/** A battle that can be played, at its place on the map. */
interface Site extends BattlePlace {
  scenario: Scenario;
}

/** A way from the atlas to something that is no battle on it. */
export interface Door {
  label: string;
  address: string;
}

/** Something else than a battle that lies on the atlas: what is written, and the battles whose fields can be picked for it. */
export interface Leaf {
  el: HTMLElement;
  places: string[];
  pick(id: string): void;
}

type Size = Pick<Ground, "width" | "height">;

/** The opening: the ancient world on one sheet, a war crossing it, and the way down to a battlefield. */
export class Atlas {
  readonly el = h("main", { class: "atlas" });
  private canvas = h("canvas", { class: "relief", "aria-label": "Relief map of the ancient Mediterranean" });
  private relief: Relief | null = null;
  private ink = new Ink();
  private page = h("div", { class: "battle-leaf" });
  private leaf = h("section", { class: "leaf" });
  /** Whose maps these are, in the corner where maps say so. */
  private credit = h("small", { class: "map-credit" });
  private marks = h("div", { class: "marks-on-map" });
  private pins = new Map<Site, HTMLElement>();
  private lines = new Map<Site, HTMLElement>();
  /** How wide each battle's name is, measured once, and where the names stand now. */
  private wide = new Map<Site, number>();
  private words: Box[] = [];
  private sites: Site[];
  private place: Site;
  private view: View;
  private flight: { from: View; to: View; since: number; lasts: number; down: boolean; done(): void } | null = null;
  private drawn = 0;
  private clock = 0;
  private resting = 0;
  /** How much of the field shows through the atlas, 0 to 1, and whether there is a field to show. */
  private through = 0;
  private ready = false;
  private uncovered: (() => void) | null = null;
  /** What lies there in place of the battle and the list of battles. */
  private laid: Leaf | null = null;
  /** How much of the battlefield the way down leads to, when that is not all of it. */
  private part: Size | undefined;
  shown = false;
  private open: (address: string) => void;

  /** `open` answers one press on a battle, wherever its name is written, and on a door. */
  constructor(battles: Scenario[], doors: Door[], open: (address: string) => void) {
    this.sites = battles.flatMap((scenario) => PLACES.filter((p) => p.id === scenario.id).map((p) => ({ ...p, scenario })));
    this.place = this.sites[0];
    this.open = open;
    this.view = this.over(this.place);
    try {
      this.relief = new Relief(this.canvas);
      this.relief.load("world").then(() => this.el.classList.add("ready"), (why) => (console.warn(why), this.el.classList.add("ready")));
    } catch (why) {
      console.warn(why);
      this.el.classList.add("ready");
    }
    // A graphics chip may drop the picture while the battle is on. It is drawn anew from the sheets.
    this.canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    this.canvas.addEventListener("webglcontextrestored", () => {
      this.relief = new Relief(this.canvas);
      for (const s of ["world", ...this.place.sheets]) this.relief.load(s).catch(console.warn);
    });
    for (const p of this.sites) {
      const pin = this.button(p, false, { class: "pin" }, h("b", {}, p.scenario.title), h("i", {}, when(p.scenario)));
      this.pins.set(p, pin);
      this.marks.append(pin);
      this.lines.set(p, this.button(p, true, {}, p.scenario.title, h("small", {}, when(p.scenario))));
    }
    this.leaf.append(h("h1", {}, "True War"), this.page, h("nav", { "aria-label": "Battles", class: this.sites.length > 5 ? "many" : "" }, ...this.lines.values()));
    if (doors.length) this.leaf.append(h("nav", { class: "doors", "aria-label": "More" }, ...doors.map(({ label, address }) => h("button", { onclick: () => open(address) }, label))));
    this.el.append(this.canvas, this.ink.el as unknown as HTMLElement, this.marks, h("div", { class: "margin" }), this.credit, this.leaf);
    this.el.hidden = true;
    // Whoever is in a hurry presses once more and is there.
    this.el.addEventListener("pointerdown", () => this.flight?.down && (this.flight.lasts = 0.01));
    void document.fonts.ready.then(() => this.wide.clear());
    this.choose(this.place, true);
  }

  /** A battle's name. Pointing at it tells of the battle and pressing it goes there. The map only travels when the name itself is not on it. */
  private button(p: Site, travels: boolean, props: Record<string, unknown>, ...children: (Node | string)[]) {
    const look = () => p !== this.place && !this.laid && this.choose(p, false, travels);
    return h(
      "button",
      {
        ...props,
        onclick: () => (this.laid ? this.laid.pick(p.id) : this.open(p.id)),
        // A name that slides under a resting pointer has not been pointed at.
        onpointermove: (e: PointerEvent) => {
          if (e.pointerType === "touch" || !(e.movementX || e.movementY)) return;
          clearTimeout(this.resting);
          this.resting = window.setTimeout(look, DWELL);
        },
        onpointerleave: () => clearTimeout(this.resting),
        onfocus: (e: FocusEvent) => (e.target as Element).matches(":focus-visible") && look(),
      },
      ...children,
    );
  }

  /** The resting view of a battle: the country around it, with the war that led there. */
  private over(p: Site): View {
    const aspect = innerWidth / innerHeight;
    const narrow = aspect < 1;
    const span = Math.min(p.span, 56 / aspect);
    // What is laid on the map covers its left side, so the battle stands in the middle of the rest.
    if (this.laid && !narrow) return { ...p.look, x: p.x - ((Math.min((LAID + innerWidth) / 2, innerWidth - 130) - innerWidth / 2) / innerHeight) * span, span, heading: 0, tilt: 0.14 };
    // On a tall screen the text lies below, so the map is centred on the battle above it.
    return narrow ? { x: p.x - p.span * 0.12, y: p.y - p.span * 0.36, span: p.span * 1.25, heading: 0, tilt: 0.1 } : { ...p.look, span, heading: 0, tilt: 0.14 };
  }

  /** The plan of the battlefield, as `src/view/field.ts` lays it on the screen. */
  private field({ scenario: { ground, scale }, ...p }: Site, { width, height: high } = this.part ?? ground): View {
    const [w, height] = [width * scale, high * scale];
    const tall = innerHeight / Math.min((innerWidth - FREE.wide) / w, (innerHeight - FREE.high) / height);
    return { x: p.x, y: p.y, span: tall / metres(p.y), heading: (p.top * Math.PI) / 180, tilt: 0 };
  }

  private choose(p: Site, atOnce = false, travels = true) {
    clearTimeout(this.resting);
    const again = p === this.place;
    this.place = p;
    for (const [q, pin] of this.pins) pin.classList.toggle("now", q === p);
    for (const [q, line] of this.lines) q === p ? line.setAttribute("aria-current", "true") : line.removeAttribute("aria-current");
    this.wide.clear();
    this.ink.show(this.laid ? { ...p, marches: [] } : p);
    this.drawn = still() ? 1 : 0;
    void this.relief?.load(p.sheets[0]).catch(console.warn);
    if (atOnce) this.view = this.over(p);
    else if (travels) void this.fly(this.over(p), 2.2);
    this.write();
    if (!again) this.leaf.scrollTop = 0;
  }

  /** Lays something else on the atlas, or with nothing the battle it is open at. */
  lay(leaf: Leaf | null) {
    if (!leaf && !this.laid) return;
    this.laid = leaf;
    this.el.classList.toggle("laid", !!leaf);
    this.choose(this.place, !this.shown);
    this.leaf.scrollTop = 0;
  }

  /** Turns to a battle's country. */
  turn(id: string) {
    const p = this.sites.find((q) => q.id === id);
    if (p && p !== this.place) this.choose(p, !this.shown);
  }

  private write(trouble?: string) {
    const p = this.place;
    const { title, date, armies: [own, other] } = p.scenario;
    const note = trouble ? [h("p", { class: "note", role: "alert" }, trouble)] : [];
    if (this.laid) this.page.replaceChildren(this.laid.el, ...note);
    else this.page.replaceChildren(
      h("h2", {}, title),
      h("p", { class: "date" }, `${date}. ${p.where}.`),
      h("p", {}, own.story),
      h("div", { class: "ways" }, h("button", { class: "main", onclick: () => this.open(p.id) }, `Command ${own.name}`),
        h("small", {}, `${count(own.strength)} soldiers against ${count(other.strength)}`),
        h("button", { class: "across", onclick: () => this.open(addressOf(p.scenario, 1)) }, `Or lead ${other.name} as ${other.general}`)),
      ...note,
    );
    const out = (href: string, words: string) => h("a", { href, target: "_blank", rel: "noopener" }, words);
    this.credit.replaceChildren(
      "Heights from ",
      out("https://github.com/tilezen/joerd/blob/master/docs/attribution.md", "Terrain Tiles"),
      ". Rivers from Natural Earth",
      ...(p.osm ? [" and © ", out("https://www.openstreetmap.org/copyright", "OpenStreetMap contributors")] : []),
      ".",
    );
  }

  private fly(to: View, lasts: number, down = false): Promise<void> {
    this.flight?.done();
    return new Promise((done) => {
      this.flight = { from: { ...this.view }, to, since: this.clock, lasts: still() ? 0.01 : lasts, down, done };
    });
  }

  /** Lies open at a battle, or at the one last looked at. */
  show(id?: string, trouble?: string) {
    const p = this.sites.find((q) => q.id === id) ?? this.place;
    if (p !== this.place) this.choose(p, true);
    this.flight?.done();
    this.flight = null;
    this.view = this.over(p);
    this.through = 0;
    this.uncovered = null;
    this.shown = true;
    this.el.hidden = false;
    this.el.classList.remove("falling");
    this.write(trouble);
  }

  /** Falls to a battle's field, and lies over it until `opened`. */
  async fall(id: string, opened: Promise<unknown>, part?: Size): Promise<void> {
    this.part = part;
    if (this.place.id !== id) this.choose(this.sites.find((p) => p.id === id) ?? this.place);
    clearTimeout(this.resting);
    const place = this.place;
    this.drawn = 1;
    this.through = 0;
    this.ready = false;
    this.el.classList.add("falling");
    const load = place.sheets.map((s) => this.relief?.load(s).catch(console.warn));
    const down = async () => {
      // The first sheet is usually there; the last one can arrive on the way.
      await Promise.race([Promise.all(load), new Promise((r) => setTimeout(r, 1200))]);
      // The battle may have failed to open in the meantime.
      if (this.el.classList.contains("falling")) await this.fly(this.field(place), FALL, true);
    };
    await Promise.all([down(), opened.then(() => (this.ready = true))]);
    if (this.through < 1) await new Promise<void>((r) => (this.uncovered = r));
    this.close();
  }

  close() {
    this.shown = false;
    this.el.hidden = true;
  }

  /** Rises from a battle's field back to the atlas. */
  async rise(id: string, part?: Size): Promise<void> {
    this.part = part;
    if (this.place.id !== id) this.choose(this.sites.find((p) => p.id === id) ?? this.place, true);
    this.view = this.field(this.place);
    this.through = 1;
    this.ready = this.shown = true;
    this.drawn = 1;
    this.el.classList.add("falling");
    this.el.hidden = false;
    await this.fly(this.over(this.place), RISE, true);
    this.show();
  }

  frame(dt: number) {
    if (!this.shown) return;
    this.clock += dt;
    const f = this.flight;
    if (f) {
      const t = Math.min(1, (this.clock - f.since) / f.lasts);
      const eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      this.view = f.down ? (f.to.span < f.from.span ? between(f.from, f.to, eased) : between(f.to, f.from, 1 - eased)) : between(f.from, f.to, eased);
      if (t >= 1) {
        this.flight = null;
        f.done();
      }
    }
    const falling = this.el.classList.contains("falling");
    if (this.el.classList.contains("ready") && this.drawn < 1 && !falling) this.drawn = Math.min(1, this.drawn + dt / MARCH);
    // A slow breath, so the sheet never lies dead on the screen.
    const v = f || falling ? this.view : { ...this.view, x: this.view.x + Math.sin(this.clock * 0.07) * this.view.span * 0.004, y: this.view.y + Math.sin(this.clock * 0.05) * this.view.span * 0.003 };
    const low = this.field(this.place).span;
    const wanted = falling && this.ready ? Math.max(0, Math.min(1, (3.6 * low - v.span) / (2.16 * low))) : 0;
    this.through += Math.max(-dt / FADE, Math.min(dt / FADE, wanted - this.through));
    if (this.through >= 1) this.uncovered?.();
    this.canvas.style.opacity = falling ? String(1 - this.through) : "";
    const [w, height] = [this.el.clientWidth, this.el.clientHeight];
    if (!w) return;
    this.relief?.resize();
    const printed = falling && this.place.strays ? smooth(3.6 * low, 12 * low, v.span) : 1;
    this.relief?.draw(v, this.place.sheets, this.clock, printed);
    this.ink.el.style.opacity = falling ? String(printed) : "";
    const l = lens(v, w / height);
    this.ink.draw(v, l, w, height, this.drawn, Math.max(0, Math.min(1, (v.span - 2) / 6)), this.words);
    this.name(l, v, w, height);
  }

  /** Puts the battles on the map. A name goes to the side where it covers nothing, and if there is none only the dot stays until it is pointed at. */
  private name(l: Lens, v: View, w: number, height: number) {
    const dots = [...this.pins].flatMap(([p, pin]) => {
      const at = project(l, v, p);
      pin.hidden = !at || at[0] < -0.1 || at[0] > 1.1 || !(this.laid?.places.includes(p.id) ?? true);
      return at && !pin.hidden ? [{ p, pin, x: at[0] * w, y: at[1] * height }] : [];
    });
    for (const { p, pin } of dots) if (!this.wide.has(p)) this.wide.set(p, pin.offsetWidth - 20);
    this.words = [];
    for (const { p, pin, x, y } of dots.sort((a, b) => Number(b.p === this.place) - Number(a.p === this.place))) {
      const now = p === this.place;
      const box = (left: boolean): Box => {
        const from = left ? x - 11 - this.wide.get(p)! : x + 11;
        return [from, y - 13, from + this.wide.get(p)!, y + (now ? 31 : 20)];
      };
      const others: Box[] = [...this.words, ...this.ink.labels, ...dots.filter((d) => d.p !== p).map((d): Box => [d.x - 6, d.y - 6, d.x + 6, d.y + 6])];
      const free = (left: boolean) => box(left)[2] < w && !others.some((o) => crosses(o, box(left)));
      const left = !free(false) && (free(true) || x > w - 130);
      const written = now || free(left);
      if (written) this.words.push(box(left));
      pin.classList.toggle("leftward", left);
      pin.classList.toggle("wordless", !written);
      pin.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }
}
