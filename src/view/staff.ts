import { wentHome } from "../shared/moment.ts";
import type { Recording, Scenario, UnitState } from "../shared/types.ts";
import { clamp, turn } from "./math.ts";
import { dressFor, mannerOf } from "./people.ts";
import { leaderDress, northern } from "./looks.ts";
import { DRESS } from "./dress.ts";
import { Action, NOBODY, WORDS } from "./footage.ts";
import type { Trunks } from "./trunks.ts";

/** Metres behind his men at which a leader rides, and seconds on each side over which his way is smoothed, and his ride round them when they turn about. */
const BEHIND = 4, EASE = 2, ROUND = 4;
/** A leader falls with his men when they are driven from the field with less than this share of them left, unless he commands the army on foot: then he does not outlive their line. */
const CUT_DOWN = 0.4;
const ABLE = 0, DEAD = 2, AWAY = 3, WITH_SHIELD = 3 << 30;

interface Leader { name: string; unit: number; side: number; dress: string; mounted: boolean }

/** Leaders ride among their men, beyond the count of the ranks. The rules know nothing of them: each is where his unit is. */
export class Staff {
  readonly leaders: Leader[] = [];

  constructor(scenario: Scenario) {
    const { units, groups = {}, armies } = scenario, lead = (name: string, unit: number): void => {
      const { side } = units[unit];
      if (this.leaders.some((l) => l.side === side && l.name === name)) return;
      const foot = new Map<string, number>();
      for (const u of units) if (u.side === side && !mannerOf(u).mounted) foot.set(dressFor(u), (foot.get(dressFor(u)) ?? 0) + u.men);
      const most = [...foot].sort((a, b) => b[1] - a[1]).map(([k]) => k), plain = most.find((k) => !northern(k)) ?? most[0], own = dressFor(units[unit]);
      // Romans and Carthaginians put officers of their own over their allies too; Greeks led on foot, and Persians from the saddle
      if (plain && !DRESS[plain].alike) this.leaders.push({ name, unit, side, dress: leaderDress(plain), mounted: true });
      else this.leaders.push({ name, unit, side, dress: own, mounted: mannerOf(units[unit]).mounted });
    };
    for (const { leader } of Object.values(groups)) {
      const unit = leader ? units.findIndex((u) => u.id === leader.with) : -1;
      if (leader && unit >= 0) lead(leader.name, unit);
    }
    armies.forEach(({ general }, side) => {
      const most = units.reduce((best, u, i) => (u.side === side && (best < 0 || u.men > units[best].men) ? i : best), -1);
      if (most >= 0) lead(general, most);
    });
  }

  /** The real second at which each leader falls, or Infinity. */
  fates({ frames, step }: Recording, { scale, units, armies }: Scenario): number[] {
    return this.leaders.map(({ name, side, unit, mounted }) => {
      const broke = mounted || armies[side].general !== name ? -1 : frames.findIndex((f) => f[unit].doing === "rout" && f[unit].because === "broken");
      if (broke >= 0) return broke * step * scale;
      const gone = frames.findIndex((f) => f[unit].doing === "gone"), last = frames[gone];
      return last && !wentHome(last[unit]) && last[unit].men < CUT_DOWN * units[unit].men ? Math.max(0, gone - 1) * step * scale : Infinity;
    });
  }

  /** Writes them into a frame after the men of the ranks. `at` says where a unit is drawn at a second. */
  write(words: Uint32Array, first: number, second: number, tps: number, at: (unit: number, second: number) => UnitState, fates: number[], trunks: Trunks): void {
    const F = new Float32Array(words.buffer, words.byteOffset, words.length);
    this.leaders.forEach(({ unit }, k) => {
      const fell = fates[k], t = Math.min(second, fell), s = at(unit, t), was = at(unit, Math.max(0, t - EASE)), next = at(unit, t + EASE);
      const x = (was.at.x + 2 * s.at.x + next.at.x) / 4, y = (was.at.y + 2 * s.at.y + next.at.y) / 4, vx = next.at.x - was.at.x, vy = next.at.y - was.at.y, far = Math.hypot(vx, vy) / (2 * EASE);
      const foot = Math.PI / 2 - s.facing, face = foot + turn(foot, far > 0.4 ? Math.atan2(vx, vy) : foot) * clamp(far), w = (first + k) * WORDS, dead = second >= fell;
      let [backX, backY] = [0, 0];
      for (let k = -ROUND; k <= ROUND; k++) {
        const { facing, depth } = at(unit, Math.max(0, t + k)), back = (depth / 2 + BEHIND) / (2 * ROUND + 1);
        (backX += Math.cos(facing) * back), (backY += Math.sin(facing) * back);
      }
      [F[w], F[w + 1]] = trunks.beside(x - backX, y - backY, 0.7);
      const act = dead ? (second > fell + 1.2 ? Action.Lie : Action.Fall) : s.doing === "rout" ? Action.Flee : far > 3 ? Action.Run : far > 0.4 ? Action.Walk : Action.Stand;
      words[w + 2] = (Math.round((face / (2 * Math.PI)) * 256) & 255) | (act << 8) | ((dead ? DEAD : s.doing === "gone" ? AWAY : ABLE) << 24);
      words[w + 3] = (WITH_SHIELD | 230) >>> 0;
      words[w + 4] = NOBODY;
      words[w + 5] = dead ? Math.round((act === Action.Lie ? fell + 1.2 : fell) * tps) : 0;
    });
  }
}
