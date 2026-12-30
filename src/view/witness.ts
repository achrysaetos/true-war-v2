import type { Chronicle } from "./chronicle.ts";
import { hash1, lerp, turn } from "./math.ts";
import { NOBODY, WORDS } from "./recording.ts";

export interface Sight {
  x: number;
  y: number;
  /** Clockwise from map up, radians. */
  facing: number;
  /** On his feet or in the saddle. */
  up: boolean;
  /** No longer on the field. */
  gone: boolean;
  /** The man he fights or watches. */
  foe: number | undefined;
}

/** Whether a man of this look is one of them. */
export const marked = (look: number): boolean => hash1((look ^ 77) >>> 0) < 0.018;

/** One of the few men whose shield is painted the other way round, whom the film finds again as the day goes on. */
export class Witness {
  man: number | undefined;
  private readonly marked: number[] = [];

  private readonly rec: Chronicle;

  constructor(rec: Chronicle) {
    this.rec = rec;
    const men = rec.roster.men;
    // the same few whom wgsl/crowd.ts paints differently
    for (let i = 0; i < rec.roster.people; i++) if (marked(men[i * 4]!)) this.marked.push(i);
  }

  /** Where a man is, or undefined while that part of the record is not open yet. */
  sight(man: number, seconds: number): Sight | undefined {
    const now = this.rec.around(seconds * this.rec.roster.ticks_per_second);
    if (!now) return undefined;
    const at = (words: Uint32Array): Sight => {
      const f = new Float32Array(words.buffer, words.byteOffset, words.length), k = man * WORDS, w = words[k + 2]!, life = (w >>> 24) & 15, foe = words[k + 4]!;
      return { x: f[k]!, y: f[k + 1]!, facing: ((w & 255) / 256) * 2 * Math.PI, up: life === 0, gone: life === 3, foe: foe === NOBODY ? undefined : foe };
    };
    const a = at(now.a.words), b = at(now.b.words);
    return { ...b, x: lerp(a.x, b.x, now.mix), y: lerp(a.y, b.y, now.mix), facing: a.facing + turn(a.facing, b.facing) * now.mix };
  }

  /** The marked man on his feet who suits best, by the lowest cost; undefined costs rule a man out. */
  choose(seconds: number, cost: (s: Sight, man: number) => number | undefined): number | undefined {
    let best: number | undefined, least = Infinity;
    for (const i of this.marked) {
      const s = this.sight(i, seconds);
      if (!s) return undefined;
      const c = s.up ? cost(s, i) : undefined;
      if (c !== undefined && c < least) (least = c), (best = i);
    }
    return best;
  }
}
