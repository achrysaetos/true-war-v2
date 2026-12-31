import { battles } from "../battles/all.ts";
import type { Onward } from "../end/ending.ts";
import { addressOf } from "../shared/led.ts";
import type { Scenario, Side } from "../shared/types.ts";
import { type Win, winAt } from "./won.ts";

/**
 * Why to fight each battle, in a few words, from the side it is told from and from the other one. An ending leads only to a
 * side that has words here. Ten other sides have none: Persia at Thermopylae already wins with its own plan, and the rest
 * still fall to one careless trick, everyone straight at the enemy general. Whoever cures one of those gives it its words.
 */
const WHY: Record<string, [string, string?]> = {
  cannae: ["Hannibal has the smaller army, and means to surround the larger one."],
  thermopylae: ["Leonidas can't win by force. He has to last until evening."],
  carrhae: ["Surena has ten thousand riders against forty thousand men.", "Crassus's own plan loses. Can you bring seven legions through the day?"],
  pydna: ["Nobody stops Macedon's pikes from the front. Find where their line opens.", "Perseus's own plan loses. Can you win before the hills pull his pikes apart?"],
  marathon: ["Athens has no archers, no horse and a mile of open plain to cross."],
  trebia: ["Two thousand men lie hidden beside the Romans, and it is soon dark.", "Sempronius's own plan loses. Can you lead his men out of the ambush?"],
  zama: ["Eighty elephants run straight at you, and Hannibal stands behind them."],
  gaugamela: ["Darius's line reaches far beyond both ends of Alexander's."],
  pharsalus: ["Caesar has half of Pompey's legionaries, and one rider to his seven."],
  trasimene: ["Fog, a lake, and an army that doesn't know you are there.", "Flaminius's own plan loses. You know where the trap lies."],
  plataea: ["The Greeks are scattered at sunrise, and the Persians are coming."],
  issus: ["Darius stands between Alexander and home, behind a steep river."],
  leuctra: ["No Spartan line has ever been broken, and yours is the shorter one."],
  alesia: ["Caesar stands between two enemies, and both attack at once.", "Vercingetorix's own plan loses. Can you break Caesar's lines?"],
  teutoburg: ["In line the legions would beat you. Now they are strung out on a road.", "Varus's own plan loses. Can you bring his legions through?"],
  hydaspes: ["Elephants stand before Porus's whole line, and horses will not face them."],
};

/** The name under which the plans and the wins of one side of a battle are kept. */
export const keepOf = (battle: Scenario, side: Side) => addressOf(battle, side).replace("/", "-");

/** Where a win leads: to the same battle from the other side, else to the next one not yet won, and last to the other sides still left. */
export function nextOf(battle: Scenario, side: Side, won: (name: string) => Win | undefined = winAt): Omit<Onward, "go"> & { address: string } | undefined {
  const at = battles.indexOf(battle), others = [...battles.slice(at + 1), ...battles.slice(0, at)];
  const open = (b: Scenario, s: Side) => !!WHY[b.id][s] && !won(keepOf(b, s));
  const [to, as] = side === 0 && open(battle, 1) ? [battle, 1 as const] : [others.find((b) => open(b, 0)) ?? others.find((b) => open(b, 1)), undefined];
  if (!to) return undefined;
  const led = as ?? (open(to, 0) ? 0 : 1), { name } = to.armies[led];
  return { address: addressOf(to, led), why: WHY[to.id][led]!, label: led === 0 ? `Next: ${to.title}` : to === battle ? `Now lead ${name}` : `Lead ${name} at ${to.title.replace(/^The /, "the ")}` };
}
