import type { Formation, Kind, Unit, Vec } from "./types.ts";

/** Metres each man takes, across the front and from rank to rank. */
export const SPACING: Record<Kind, { file: number; rank: number }> = {
  heavy: { file: 1, rank: 1.2 },
  light: { file: 1.2, rank: 1.4 },
  spears: { file: 1, rank: 1.2 },
  skirmisher: { file: 2.4, rank: 2.4 },
  cavalry: { file: 1.6, rank: 3 },
  lightCavalry: { file: 2.4, rank: 3.6 },
  horseArcher: { file: 2.4, rank: 3.6 },
  lancer: { file: 1.6, rank: 3 },
  camels: { file: 3, rank: 4 },
  bowmen: { file: 1.2, rank: 1.4 },
  pikes: { file: 1, rank: 1 },
  chariots: { file: 5, rank: 6 },
  elephants: { file: 6, rank: 8 },
  engines: { file: 4, rank: 4 },
  baggage: { file: 2, rank: 3 },
};

export const mounted = (kind: Kind) => kind === "cavalry" || kind === "lightCavalry" || kind === "horseArcher" || kind === "lancer" || kind === "camels";

type Ranked = Pick<Unit, "kind" | "men" | "companies">;

/** Lines a unit may be packed into behind one another when its front is drawn narrow. */
const LINES = 8;

/** How a unit stands at this width. Solid units are one company of all their men. */
export interface Layout {
  /** Companies side by side, and lines of them. */
  abreast: number;
  lines: number;
  /** Men side by side and behind each other in one company. */
  files: number;
  ranks: number;
  /** Metres from the middle of a company to the next, along the front and from line to line. */
  across: number;
  back: number;
  /** Metres from the first rank to the last. */
  depth: number;
}

/**
 * A narrower front puts companies behind each other. A wider one first opens every company to more files, as long as men last,
 * and what is left over goes into the gaps, so that the unit is always just as wide as it was drawn.
 */
export function layout({ kind, men, companies }: Ranked, width: number): Layout {
  if (!companies) {
    const { file, rank } = SPACING[kind], files = Math.max(1, Math.min(men, Math.round(width / file))), ranks = Math.max(1, Math.ceil(men / files));
    return { abreast: 1, lines: 1, files, ranks, across: width, back: ranks * rank, depth: ranks * rank };
  }
  const { count, gap, behind, spacing: [file, rank] } = companies, each = companies.files * companies.ranks, body = companies.files * file;
  const abreast = Math.max(1, Math.min(count, Math.floor((width + gap) / (body + gap) + 0.02))), lines = Math.ceil(count / abreast);
  const files = Math.max(companies.files, Math.min(companies.files * 2, Math.floor(((width + gap) / abreast - gap) / file + 0.02))), ranks = Math.ceil(each / files);
  const across = abreast > 1 ? (width - files * file) / (abreast - 1) : width, back = ranks * rank + behind;
  return { abreast, lines, files, ranks, across, back, depth: lines * back - behind };
}

/** The narrowest and widest front a unit may be drawn with. */
export function widths({ kind, men, companies }: Ranked) {
  if (!companies) return { min: Math.ceil(men / 24) * SPACING[kind].file, max: Math.floor(men / 2) * SPACING[kind].file };
  const { count, files, gap, spacing: [file] } = companies, front = (n: number, wide: number) => n * (wide * file + gap) - gap;
  return { min: front(Math.ceil(count / LINES), files), max: front(count, files * 2) };
}

export const forward = (facing: number): Vec => ({ x: Math.cos(facing), y: Math.sin(facing) });

/** The corners of a body: front left, front right, rear right, rear left. */
export function corners({ at, facing, width }: Formation, depth: number): [Vec, Vec, Vec, Vec] {
  const f = forward(facing);
  const point = (ahead: number, left: number) => ({ x: at.x + f.x * ahead - f.y * left, y: at.y + f.y * ahead + f.x * left });
  return [point(depth / 2, width / 2), point(depth / 2, -width / 2), point(-depth / 2, -width / 2), point(-depth / 2, width / 2)];
}
