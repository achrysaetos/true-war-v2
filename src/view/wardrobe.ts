import type { FigureFile } from "./crowd.ts";
import { dressOf, guise, mountOf } from "./looks.ts";
import type { Roster } from "./recording.ts";

export interface Assets {
  figures: FigureFile;
  bin: ArrayBuffer;
}
type Mesh = Omit<FigureFile["figures"][number], "name" | "variant">;
/** Each figure has its own pair of files, written by tools/sculpt.py, so that two people can sculpt at once. */
const MESHES = import.meta.glob<Mesh[]>("../assets/figures/*.json", { eager: true, import: "default" });
const SHAPES = import.meta.glob<string>("../assets/figures/*.bin", { eager: true, query: "?url", import: "default" });

/** Every sculpted figure, fetched when the first battle that has such men or beasts needs it. */
export class Wardrobe {
  private readonly held = new Map<string, Uint8Array>();
  private readonly coming = new Map<string, Promise<void>>();

  /** Fetches what the people of a battle wear and ride. */
  async fetch(roster: Roster): Promise<void> {
    await Promise.all(needed(roster).map((name) => {
      let p = this.coming.get(name);
      if (!p) {
        p = this.get(name);
        this.coming.set(name, p);
        p.catch(() => this.coming.delete(name)); // so that a lost connection can be tried again
      }
      return p;
    }));
  }

  private async get(name: string): Promise<void> {
    const url = SHAPES[`../assets/figures/${name}.bin`];
    if (!url) throw new Error(`There is no sculpted figure called ${name}.`);
    const r = await fetch(url);
    if (!r.ok) throw new Error(`The figure ${name} could not be loaded.`);
    this.held.set(name, new Uint8Array(await r.arrayBuffer()));
  }

  /** The figures of one battle, laid end to end for the graphics chip. */
  lay(roster: Roster): Assets {
    const names = needed(roster), figures: FigureFile["figures"] = [];
    const bins = names.map((n) => {
      const b = this.held.get(n);
      if (!b) throw new Error(`The figure ${n} is wanted before it was loaded: wait for ready() before show().`);
      return b;
    });
    const bin = new Uint8Array(bins.reduce((n, b) => n + b.byteLength, 0));
    let at = 0;
    names.forEach((name, k) => {
      bin.set(bins[k]!, at);
      for (const [variant, { lods }] of MESHES[`../assets/figures/${name}.json`]!.entries()) figures.push({ name, variant, lods: lods.map((l) => ({ ...l, v: l.v + at, i: l.i + at })) });
      at += bins[k]!.byteLength;
    });
    return { figures: { figures }, bin: bin.buffer };
  }
}

function needed(r: Roster): string[] {
  const seen = new Set<number>(), names = new Set<string>();
  for (let i = 0; i < r.people; i++) {
    const kind = r.men[i * 4 + 1]! >>> 16, who = r.men[i * 4 + 3]! & 0xffff, key = kind * 65536 + who;
    if (seen.has(key)) continue;
    seen.add(key);
    const k = r.kinds[kind]!, side = who & 255;
    for (const f of dressOf(guise(k, r.names.role[who >>> 8] ?? "", side), side).figures) names.add(f);
    const mount = mountOf(k);
    if (mount) names.add(mount);
  }
  return [...names].sort();
}
