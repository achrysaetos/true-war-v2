import type { Dress } from "./dress.ts";

/** Reds or blues: what tells two armies apart. */
export type Hue = "red" | "blue";
/** The middle of each, in degrees. */
const MIDDLE: Record<Hue, number> = { red: 8, blue: 218 };

function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), c = hi - lo, l = (hi + lo) / 2;
  const h = !c ? 0 : hi === r ? ((g - b) / c + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return [h * 60, c ? c / (1 - Math.abs(2 * l - 1)) : 0, l];
}
function toHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l), part = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); };
  return `#${part(0)}${part(8)}${part(4)}`;
}
const hueOf = (hex: string): Hue => { const [h] = toHsl(hex); return h > 75 && h < 300 ? "blue" : "red"; };

/** Whether a kind of soldier goes in reds or in blues. */
export const wears = ({ people, shield }: Dress): Hue => hueOf(people ?? shield);

/** A color as an army of this hue would wear it. Tan, bronze and undyed wool belong to everybody. */
function dye(hex: string, hue: Hue): string {
  const [h, s, l] = toHsl(hex);
  if (s < 0.12 || hueOf(hex) === hue || (h > 26 && h < 75)) return hex;
  const off = ((h - MIDDLE[hue === "red" ? "blue" : "red"] + 540) % 360) - 180;
  return toHex((MIDDLE[hue] + off * 0.35 + 360) % 360, s, l);
}

/** The same dress in the other hue, for a battle whose two armies would look alike. */
export function dyed(d: Dress, hue: Hue): Dress {
  const { shield, cloth, cloth2, mark, people, plume } = d, to = (hex: string) => dye(hex, hue);
  return { ...d, shield: to(shield), cloth: to(cloth), cloth2: to(cloth2), mark: to(mark), ...(people && { people: to(people) }), ...(plume && { plume: to(plume) }) };
}
