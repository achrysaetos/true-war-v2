import { type Plan, type Recording, type Scenario, type Side, stands } from "../shared/types.ts";
import { readOwn } from "../own/own.ts";
import { fits, RULES, unwrap, wrap } from "./envelope.ts";
import type { Named, Recipe } from "./fields.ts";
import type { Letter } from "./letters.ts";
import * as today from "./rules.ts";

/** Where the game is published. Inside claude.ai the page does not know its own address. */
const PUBLISHED = "https://claude.ai/artifact/6w44xtn3WjJwTbackm8cQe";

/** The rules a letter was written under, and the file they come from unless they are those of this page. */
export interface Rules {
  name: string;
  file?: string;
  battles: Scenario[];
  /** Missing from rules older than battles of the players' own. No letter written under them speaks of one. */
  raised?: typeof today.raised;
  simulate: typeof today.simulate;
  led: typeof today.led;
  plain: typeof today.plain;
  read: typeof today.read;
  write: typeof today.write;
  sealOf: typeof today.sealOf;
}
export const TODAY: Rules = { name: RULES, ...today };

/** A battle as people play it with each other. */
export type Battle = Scenario & { recipe?: Recipe };
export const nameOf = ({ id, recipe }: Battle): Named => recipe ?? id;
/** Undefined when these rules know of no such battle. */
export function battleOf(rules: Rules, named: Named): Battle | undefined {
  if (typeof named === "string") return rules.battles.find((b) => b.id === named);
  const recipe = readOwn(named);
  return recipe && rules.raised ? { ...rules.raised(recipe), recipe: { ground: recipe.ground, hosts: recipe.hosts } } : undefined;
}

/** Null when the page no longer has them. */
export async function rulesOf(name: string): Promise<Rules | null> {
  if (name === RULES) return TODAY;
  const file = new URL(`rules/${name}.js`, document.baseURI).href;
  try {
    return { name, file, ...(await import(/* @vite-ignore */ file)) };
  } catch {
    return null;
  }
}

/** What came: a letter with its rules, or why it can't be opened. */
export async function receive(word: string): Promise<{ letter: Letter; rules: Rules } | "damaged" | "gone"> {
  const envelope = unwrap(word);
  if (!envelope) return "damaged";
  const rules = await rulesOf(envelope.rules);
  if (!rules) return "gone";
  try {
    return { rules, letter: rules.read(envelope.kind, envelope.text) };
  } catch {
    return "damaged";
  }
}

/** The text that goes to a friend: an address if the letter fits in one, or else a message to paste. */
export function posted(letter: Letter, rules: Rules, words: string): { text: string; short: boolean } {
  const word = wrap({ kind: letter.kind, rules: rules.name, text: rules.write(letter) });
  const home = window === window.top ? location.href.replace(/#.*/, "") : PUBLISHED;
  if (fits(word)) return { text: `${home}#${word}`, short: true };
  return { text: `${words}\n\nOpen ${home}#friend and paste this whole message there.\n\n${word}`, short: false };
}

/** A battle between two people, as whoever leads this side sees it. Both have the same goal, unlike a player alone, who may get another puzzle from the other side. */
export const between = (rules: Rules, { other: _, ...battle }: Scenario, side: Side) => rules.led(battle, side);

export interface Result {
  /** 1 when the army won, 0 when nobody did, and -1 when it lost. */
  won: number;
  /** Real men lost, of the army and of its enemy. */
  lost: [number, number];
}

/** What a battle came to for the player, who is side 0. */
export function resultOf(scenario: Scenario, { outcome: { winner, lost } }: Recording): Result {
  const men = (side: Side) => Math.round((lost[side] * stands(scenario, side)) / 100) * 100;
  return { won: winner === null ? 0 : winner === 0 ? 1 : -1, lost: [men(0), men(1)] };
}
export const fought = (rules: Rules, scenario: Scenario, plan: Plan) => resultOf(scenario, rules.simulate(scenario, [plan, scenario.armies[1].plan]));

/** Above 0 when `a` is better: first who won, then how many more men the enemy lost. */
export const better = (a: Result, b: Result) => a.won - b.won || a.lost[1] - a.lost[0] - (b.lost[1] - b.lost[0]);
