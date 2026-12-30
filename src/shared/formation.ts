import type { Formation, Kind, Vec } from "./types.ts";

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
};

export const mounted = (kind: Kind) => kind === "cavalry" || kind === "lightCavalry" || kind === "horseArcher" || kind === "lancer" || kind === "camels";

/** How many men stand side by side at this width, how many ranks that makes, and how deep they are. */
export function ranks(kind: Kind, men: number, width: number) {
  const { file, rank } = SPACING[kind];
  const files = Math.max(1, Math.min(men, Math.round(width / file)));
  const deep = Math.max(1, Math.ceil(men / files));
  return { files, ranks: deep, depth: deep * rank };
}

/** The narrowest and widest front a unit may be drawn with. */
export function widths(kind: Kind, men: number) {
  const { file } = SPACING[kind];
  return { min: Math.ceil(men / 24) * file, max: Math.floor(men / 2) * file };
}

export const forward = (facing: number): Vec => ({ x: Math.cos(facing), y: Math.sin(facing) });

/** The corners of a body: front left, front right, rear right, rear left. */
export function corners({ at, facing, width }: Formation, depth: number): [Vec, Vec, Vec, Vec] {
  const f = forward(facing);
  const point = (ahead: number, left: number) => ({ x: at.x + f.x * ahead - f.y * left, y: at.y + f.y * ahead + f.x * left });
  return [point(depth / 2, width / 2), point(depth / 2, -width / 2), point(-depth / 2, -width / 2), point(-depth / 2, width / 2)];
}
