import { battles } from "../battles/all.ts";
import type { Plan, Scenario, Side } from "../shared/types.ts";
import { below, type Pen, Reader, Writer } from "./bits.ts";
import { type Named, passNamed, raised } from "./fields.ts";
import { passPlan } from "./plans.ts";

/** Whose army a letter speaks of, and on which field. Both are as the battle is listed or was raised, whoever leads it here. */
interface Seat {
  battle: Named;
  side: Side;
  from: string;
}
/** "Do better than this": how the writer led his army, and against what. */
export interface Dare extends Seat {
  kind: "dare";
  plan: Plan;
  /** Left out when the enemy did what history has him do. */
  foe?: Plan;
}
/** A plan is fixed, and this much is shown of it: a fingerprint that fits no other. */
export interface Sealed extends Seat {
  kind: "seal";
  seal: string;
}
/** A plan against a sealed one. The side is that of whoever answers. */
export interface Answer extends Seat {
  kind: "answer";
  seal: string;
  plan: Plan;
}
/** The sealed plan and its key, and the answer unless its writer still has it. The side is that of the sealed plan. */
export interface Duel extends Seat {
  kind: "duel";
  key: string;
  plan: Plan;
  other?: Plan;
  /** Who gave the answer. */
  to: string;
}
export type Letter = Dare | Sealed | Answer | Duel;
export type Kind = Letter["kind"];

/** Letters and digits that a fingerprint and a key are long. */
export const SEAL = 20;
export const KEY = 11;
const NAME = 24;
const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

function passName(pen: Pen, name = "") {
  const bytes = new TextEncoder().encode(name);
  const long = below(pen, "long", 128, bytes.length);
  return new TextDecoder().decode(Uint8Array.from({ length: long }, (_, i) => below(pen, "name", 256, bytes[i] ?? 0)));
}
const passSign = (pen: Pen, long: number, sign = "") => Array.from({ length: long }, (_, i) => DIGITS[below(pen, `sign${i}`, 62, Math.max(0, DIGITS.indexOf(sign[i])))]).join("");

/** Writes a letter with the pen, or reads one of this kind. */
function pass(pen: Pen, kind: Kind, l?: Letter): Letter {
  const battle = passNamed(pen, l?.battle);
  const scenario: Scenario = typeof battle === "string" ? battles.find((b) => b.id === battle)! : raised(battle);
  const side = Number(pen.bit("side", l?.side === 1)) as Side;
  const over = (1 - side) as Side;
  const maybe = (plan: Plan | undefined) => (pen.bit("other", plan !== undefined) ? passPlan(pen, scenario, over, plan) : undefined);
  const seat = () => ({ battle, side, from: passName(pen, l?.from) });
  if (kind === "seal") {
    const seal = passSign(pen, SEAL, l?.kind === kind ? l.seal : "");
    return { kind, seal, ...seat() };
  }
  if (kind === "answer") {
    const was = l?.kind === kind ? l : undefined;
    const seal = passSign(pen, SEAL, was?.seal);
    return { kind, seal, plan: passPlan(pen, scenario, side, was?.plan), ...seat() };
  }
  if (kind === "duel") {
    const was = l?.kind === kind ? l : undefined;
    const key = passSign(pen, KEY, was?.key);
    const [plan, other] = [passPlan(pen, scenario, side, was?.plan), maybe(was?.other)];
    return { kind, key, plan, ...(other && { other }), to: passName(pen, was?.to), ...seat() };
  }
  const was = l?.kind === kind ? l : undefined;
  const [plan, foe] = [passPlan(pen, scenario, side, was?.plan), maybe(was?.foe)];
  return { kind, plan, ...(foe && { foe }), ...seat() };
}

export function write(letter: Letter): string {
  const pen = new Writer();
  pass(pen, letter.kind, letter);
  return pen.text();
}

/** What a letter of this kind says. It comes from somebody else, so it throws unless every part of it makes sense. */
export const read = (kind: Kind, text: string): Letter => pass(new Reader(text), kind);

/** A name as it may be signed and shown. */
export const signed = (name: string) => [...name.replace(/[\p{C}\p{Z}\s]+/gu, " ").trim()].slice(0, NAME).join("");

/** The fingerprint of a plan. It says nothing of the plan without the key, and no other plan has the same. */
export async function sealOf(rules: string, { battle, side, plan, key }: Pick<Duel, "battle" | "side" | "plan" | "key">): Promise<string> {
  const said = [rules, key, write({ kind: "dare", battle, side, plan, from: "" })].join(" ");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(said)));
  return Array.from({ length: SEAL }, (_, i) => DIGITS[hash[i] % 62]).join("");
}
export const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(KEY)), (n) => DIGITS[n % 62]).join("");
