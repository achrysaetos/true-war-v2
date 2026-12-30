import type { Kind } from "./recording.ts";
import { CARNYX, DRESS, HORN, POLE, type Dress } from "./dress.ts";

type Rgb = [number, number, number];
const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;

/** `kind` may end in "+standard" or "+trumpet" for the man who carries one, or in "+officer". */
export function dressOf(kind: string, side: number): Dress {
  const [people, carries] = kind.split("+") as [string, string?], own = DRESS[people] ?? (side === 0 ? DRESS.legionary! : DRESS.libyan!);
  if (!carries) return own;
  if (carries === "officer") return DRESS[side === 0 ? "roman-officer" : "punic-officer"]!;
  const nation = own.figures[0] === "gaul" ? "gaul" : side === 0 ? "roman" : "punic";
  return { ...own, figures: [`${nation}_${carries}`], weapon: carries === "standard" ? POLE : nation === "gaul" ? CARNYX : HORN, long: nation === "gaul" && carries === "standard", missile: false };
}

/** What a man goes as, for `dressOf`: his kind, or its officer, bearer or trumpeter. Riders all look alike. */
export const guise = (kind: Kind, role: string): string => (kind.mounted || role === "man" ? kind.id : `${kind.id}+${role}`);
/** The figure of the animal he rides. */
export const mountOf = (kind: Kind): string | null => (kind.mounted ? "horse" : null);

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
  [d.device, d.hem ? 1 : 0, d.checks ? 1 : 0, d.woven ? 1 : 0].forEach((v, i) => out.setUint32(at + 128 + i * 4, v, true));
}
