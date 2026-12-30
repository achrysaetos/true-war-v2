import type { SoldierKind } from "./footage.ts";
import { DRESS, HORN, CARNYX, POLE, type Dress } from "./dress.ts";

type Rgb = [number, number, number];
const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;

/** Whose officers, bearers and trumpeters look like the rest of them, since the leaders' figures are Roman and Punic. */
const alike = (kind: string): boolean => !!DRESS[kind]?.alike;
/** Gauls and Germans follow chiefs of their own, in mail and a helmet, behind the boar and the carnyx. */
export const northern = (kind: string): boolean => /^(gaul|german)/.test(DRESS[kind]?.figures[0] ?? "");
/** Whose officers, standards and horns a people has, wherever its army stands. Riders all look alike, so this is about men on foot. */
const nationOf = (kind: string): "roman" | "gaul" | "punic" => (northern(kind) ? "gaul" : /^(legionary|triarius|veles|auxiliary|roman)/.test(dressOf(kind).figures[0]!) ? "roman" : "punic");
export const leaderDress = (kind: string): string => {
  if (alike(kind)) return kind;
  if (northern(kind)) return `${kind}+chief`;
  const officer = DRESS[kind]?.officer ?? `${nationOf(kind)}-officer`, [, hue] = kind.split("~");
  return hue && DRESS[`${officer}~${hue}`] ? `${officer}~${hue}` : officer;
};
/** `kind` may end in "+standard" or "+trumpet" for the man who carries one, or in "+chief". */
export function dressOf(kind: string): Dress {
  const [people, carries] = kind.split("+") as [string, string?], own = DRESS[people];
  if (!own) throw new Error(`nobody has said what "${people}" wear`);
  if (!carries || alike(people)) return own;
  if (carries === "chief") return { ...own, figures: DRESS["german-noble"]!.figures, weapon: DRESS["german-noble"]!.weapon };
  const nation = nationOf(people);
  return { ...own, figures: [`${nation}_${carries}`], weapon: carries === "standard" ? POLE : nation === "gaul" ? CARNYX : HORN, long: nation === "gaul" && carries === "standard", missile: false };
}

/** What a man goes as, for `dressOf`: his kind, or his kind's officer, bearer or trumpeter. Riders all look alike. */
export function guise(kind: SoldierKind, role: string): string {
  if (kind.mounted) return kind.id;
  if (role === "officer" || role === "general") return leaderDress(kind.id);
  return kind.id + (role === "standard" ? "+standard" : role === "trumpet" ? "+trumpet" : "");
}
/** The figure of the animal he rides. */
export const mountOf = (kind: SoldierKind): string | null => (kind.drives === "elephant" ? "elephant" : kind.drives ? "chariot" : kind.mounted ? "horse" : null);

/** Nine vec4s a figure, matching `Look` in the shaders. */
export const LOOK_BYTES = 144;
export function writeLook(out: DataView, at: number, d: Dress, horse: boolean): void {
  const put = (k: number, c: Rgb, w: number): void => [...c, w].forEach((v, i) => out.setFloat32(at + k * 16 + i * 4, v, true));
  put(0, hex(d.cloth), d.vary);
  put(1, hex(d.cloth2), d.vary);
  put(2, hex(d.shield), 1);
  put(3, hex(d.mark), 1);
  put(4, hex(d.skin), d.skinVary);
  put(5, hex(d.hair), 1);
  put(6, d.plume ? hex(d.plume) : [0, 0, 0], d.plume ? 1 : 0);
  put(7, hex(d.people ?? d.shield), horse ? 1 : 0);
  [d.device, d.hem ? 1 : 0, d.checks ? 1 : 0, d.drives === "elephant" ? 3 : d.horse === 3 ? 2 : d.woven ? 1 : 0].forEach((v, i) => out.setUint32(at + 128 + i * 4, v, true));
}
