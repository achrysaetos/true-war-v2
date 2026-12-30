import { corners } from "../shared/formation.ts";
import { moment } from "../shared/moment.ts";
import type { Happening, Recording, Scenario, UnitState, Vec } from "../shared/types.ts";
import { clamp, hash, lerp, smooth } from "./math.ts";

const INK = "46, 38, 34", SIDES = ["44, 79, 147", "165, 53, 43"];
/** Below this much heart a unit is about to break. */
const WAVERS = 0.35;
/** Seconds words stay beside a unit, and how many may be read at once. */
const STAYS = 4, MOST = 4;
/** An army gives up when this share of its men has broken, by the rules. */
const LOST = 0.5;

type Sight = (x: number, y: number) => [number, number] | null;
/** News of one unit, worded. */
interface Word { from: number; unit: number; text: string; worth: number }

const SAYS: Partial<Record<Happening["kind"], [string, number]>> = {
  flank: ["is struck in the flank", 3], rear: ["is struck from behind", 4], waver: ["wavers", 2], break: ["breaks", 5], destroyed: ["is destroyed", 5],
};

/** Ink over the picture that makes the fight readable: how firmly each body holds, where it is struck, and who is getting the better of whom. */
export class Signs {
  readonly canvas = document.createElement("canvas");
  private readonly ink = this.canvas.getContext("2d")!;
  private readonly scenario: Scenario;
  private readonly strength: [number, number];
  private recording?: Recording;
  private words: Word[] = [];

  constructor(scenario: Scenario) {
    this.scenario = scenario;
    this.strength = [0, 1].map((side) => scenario.units.reduce((n, u) => n + (u.side === side ? u.men : 0), 0)) as [number, number];
  }

  clear(): void {
    this.canvas.hidden = true;
  }

  /** `near` is the camera's distance: close to the men the ink gives way to them. */
  draw(recording: Recording, time: number, near: number, sight: Sight): void {
    const { canvas, ink } = this, sharp = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.hidden = false;
    if (canvas.width !== Math.round(w * sharp) || canvas.height !== Math.round(h * sharp)) (canvas.width = Math.round(w * sharp)), (canvas.height = Math.round(h * sharp));
    ink.setTransform(sharp, 0, 0, sharp, 0, 0);
    ink.clearRect(0, 0, w, h);
    ink.lineCap = "round";
    if (recording !== this.recording) this.read(recording);
    const now = moment(recording, time), then = moment(recording, Math.max(0, time - 5)), over = smooth(70, 190, near), { width, height } = this.scenario.ground;
    const at = (p: Vec): [number, number] | null => sight(p.x - width / 2, p.y - height / 2);
    if (over > 0.02) {
      now.forEach((u, i) => u.doing !== "gone" && u.doing !== "rout" && !this.light(i) && this.body(u, i, over, time, at));
      this.blows(now, over, at);
      this.odds(now, then, over, at);
    }
    this.say(now, time, at, w, h);
    this.balance(now, w);
  }

  /** Skirmishers come and go without deciding anything, so no ink is spent on them. */
  private light(unit: number): boolean {
    return this.scenario.units[unit].kind === "skirmisher";
  }

  /** Words for what happens, with repeats of the same news left out. */
  private read(recording: Recording): void {
    this.recording = recording;
    const told = new Map<string, number>();
    this.words = recording.happenings.flatMap((h) => {
      const who = this.scenario.units[h.unit].name.split(",")[0], says = SAYS[h.kind], key = `${h.unit} ${h.kind}`;
      if (!says || this.light(h.unit) || h.time - (told.get(key) ?? -Infinity) < 25) return [];
      told.set(key, h.time);
      const many = /(s|i|en)$/.test(who), text = many ? says[0].replace("is ", "are ").replace(/^(waver|break)s$/, "$1") : says[0];
      return [{ from: h.time, unit: h.unit, text: `${who} ${text}`, worth: says[1] }];
    });
  }

  /** A line around the body as a draughtsman would make it: whole while the men hold, worn through as their heart goes. */
  private body(u: UnitState, i: number, over: number, time: number, at: (p: Vec) => [number, number] | null): void {
    const { ink } = this, wide = { ...u, width: u.width + 3 }, edge = corners(wide, u.depth + 3), side = this.scenario.units[i].side, firm = clamp(u.morale), wavers = firm < WAVERS;
    ink.strokeStyle = `rgba(${wavers ? SIDES[side] : INK}, ${over * (wavers ? 0.75 + 0.25 * Math.sin(time * 7) : 0.5)})`;
    ink.lineWidth = wavers ? 2 : 1.1;
    let along = 0;
    ink.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = edge[k], b = edge[(k + 1) % 4], n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 3));
      for (let q = 0; q < n; q++, along++) {
        if (hash(i * 97 + along * 13) > lerp(0.3, 1.02, firm)) continue;
        const from = at(mix(a, b, q / n)), to = at(mix(a, b, (q + 1) / n));
        if (from && to) (ink.moveTo(...from), ink.lineTo(...to));
      }
    }
    ink.stroke();
  }

  /** Short strokes driven into the side or back of a body that is struck there, in the color of those who strike. */
  private blows(now: UnitState[], over: number, at: (p: Vec) => [number, number] | null): void {
    const { ink, scenario } = this;
    now.forEach((u, i) => {
      if (this.light(i) || !u.hit || u.hit === "front" || u.doing === "gone") return;
      now.forEach((o, j) => {
        if (scenario.units[j].side === scenario.units[i].side || this.light(j) || (o.doing !== "fight" && o.doing !== "charge") || Math.hypot(o.at.x - u.at.x, o.at.y - u.at.y) > (o.width + o.depth + u.width + u.depth) / 2 + 4) return;
        const c = Math.cos(u.facing), s = Math.sin(u.facing), dx = o.at.x - u.at.x, dy = o.at.y - u.at.y, ahead = (dx * c + dy * s) / (u.depth / 2 + 1), left = (-dx * s + dy * c) / (u.width / 2 + 1);
        const rear = ahead < -1 && -ahead > Math.abs(left), flank = !rear && Math.abs(left) > 1 && Math.abs(left) > ahead;
        if (!rear && !flank) return;
        const [F, L] = rear ? [-1, 0] : [0, Math.sign(left)], long = rear ? u.width : u.depth;
        ink.strokeStyle = `rgba(${SIDES[scenario.units[j].side]}, ${0.95 * over})`;
        ink.lineWidth = 2.4;
        ink.beginPath();
        for (let q = -long / 2; q <= long / 2; q += 4) {
          const f = F ? (F * u.depth) / 2 : q, l = L ? (L * u.width) / 2 : q, place = (out: number): Vec => ({ x: u.at.x + c * (f + F * out) - s * (l + L * out), y: u.at.y + s * (f + F * out) + c * (l + L * out) });
          const from = at(place(9)), to = at(place(1));
          if (from && to) (ink.moveTo(...from), ink.lineTo(...to));
        }
        ink.stroke();
      });
    });
  }

  /** Arrowheads where two fronts meet, pointing at whoever will break first if it goes on like this. */
  private odds(now: UnitState[], then: UnitState[], over: number, at: (p: Vec) => [number, number] | null): void {
    const { ink, scenario } = this, lasts = (i: number): number => now[i].morale / Math.max(0.0005, (then[i].morale - now[i].morale) / 5);
    now.forEach((a, i) => {
      const j = a.foe, b = now[j];
      // each pair once
      if (!b || this.light(i) || this.light(j) || a.doing !== "fight" || b.doing !== "fight" || (b.foe === i && j < i)) return;
      const ratio = Math.log2(lasts(i) / lasts(j)), heads = Math.min(3, Math.floor(Math.abs(ratio) / 0.6));
      if (!heads) return;
      const [win, lose] = ratio > 0 ? [a, b] : [b, a], side = scenario.units[ratio > 0 ? i : j].side;
      const p = at(mix(win.at, lose.at, (win.depth / 2 + 1) / Math.max(1, (win.depth + lose.depth) / 2 + 2))), q = at(lose.at);
      if (!p || !q) return;
      const far = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, x = (q[0] - p[0]) / far, y = (q[1] - p[1]) / far, size = 7;
      for (let k = 0; k < heads; k++) {
        const cx = p[0] + x * (k * 6 - 2), cy = p[1] + y * (k * 6 - 2);
        for (const [color, wide] of [["rgba(247, 243, 234, ", 6], [`rgba(${SIDES[side]}, `, 2.6]] as const) {
          ink.strokeStyle = `${color}${over})`;
          ink.lineWidth = wide;
          ink.beginPath();
          ink.moveTo(cx - x * size - y * size * 1.5, cy - y * size + x * size * 1.5);
          ink.lineTo(cx, cy);
          ink.lineTo(cx - x * size + y * size * 1.5, cy - y * size - x * size * 1.5);
          ink.stroke();
        }
      }
    });
  }

  /** The news of the moment beside those it is about, the weightiest first. */
  private say(now: UnitState[], time: number, at: (p: Vec) => [number, number] | null, w: number, h: number): void {
    const { ink, scenario } = this, taken: [number, number, number, number][] = [], said = new Set<number | string>();
    const news = this.words.filter((n) => time >= n.from && time < n.from + STAYS).sort((a, b) => b.worth - a.worth || b.from - a.from);
    ink.textAlign = "center";
    ink.lineJoin = "round";
    for (const n of news) {
      if (taken.length >= MOST || said.has(n.unit) || said.has(n.text)) continue;
      const u = now[n.unit], p = at(u.at);
      if (!p || p[0] < 0 || p[1] < 0 || p[0] > w || p[1] > h) continue;
      const { text } = n, shows = smooth(0, 0.35, time - n.from) * (1 - smooth(STAYS - 0.8, STAYS, time - n.from));
      ink.font = `italic 17px "Libre Caslon Text", Georgia, serif`;
      const half = ink.measureText(text).width / 2 + 8, x = clamp(p[0], half, w - half), body = corners(u, u.depth).map(at), top = Math.min(...body.map((c) => c?.[1] ?? p[1])), under = Math.max(...body.map((c) => c?.[1] ?? p[1]));
      const y = [top - 12, under + 24, top - 34, under + 46].find((y) => y > 90 && y < h - 90 && taken.every(([l, t, r, b]) => x + half < l || x - half > r || y + 6 < t || y - 18 > b));
      if (y === undefined) continue;
      taken.push([x - half, y - 18, x + half, y + 6]);
      said.add(n.unit).add(n.text);
      ink.globalAlpha = shows;
      ink.strokeStyle = "rgba(247, 243, 234, 0.9)";
      ink.lineWidth = 5;
      ink.strokeText(text, x, y);
      ink.fillStyle = `rgb(${SIDES[scenario.units[n.unit].side]})`;
      ink.fillText(text, x, y);
      ink.globalAlpha = 1;
    }
  }

  /** How far each army is from giving up: two lines that shrink toward the middle as its units break. */
  private balance(now: UnitState[], w: number): void {
    const { ink, scenario } = this, long = Math.min(170, w * 0.16), y = 34;
    if (w < 700) return;
    ink.font = `15px "Alegreya Sans", "Gill Sans", sans-serif`;
    for (const side of [0, 1] as const) {
      const broken = now.reduce((n, u, i) => n + (scenario.units[i].side === side && (u.doing === "rout" || (u.doing === "gone" && u.because !== "spent")) ? scenario.units[i].men : 0), 0);
      const holds = clamp(1 - broken / this.strength[side] / LOST), way = side ? 1 : -1, x = w / 2 + way * 7;
      ink.lineCap = "butt";
      for (const [share, color, wide] of [[1, `rgba(${INK}, 0.25)`, 1], [holds, `rgb(${SIDES[side]})`, 5]] as const) {
        ink.strokeStyle = color;
        ink.lineWidth = wide;
        ink.beginPath();
        ink.moveTo(x, y);
        ink.lineTo(x + way * long * share, y);
        ink.stroke();
      }
      ink.fillStyle = `rgb(${SIDES[side]})`;
      ink.textAlign = side ? "left" : "right";
      ink.fillText(scenario.armies[side].name, x + way * (long + 10), y + 5);
    }
  }
}

const mix = (a: Vec, b: Vec, k: number): Vec => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
