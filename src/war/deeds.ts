import { moments, nameOf } from "../end/moments.ts";
import type { Doing, Recording, Scenario } from "../shared/types.ts";

const FIGHTS: Doing[] = ["charge", "fight", "shoot", "pursue"];

const HELD = "Held its ground";
const STOOD = "Stood by";
/** The words for a body that did nothing to be told of. */
export const PLAIN = [HELD, STOOD];

/** What the units of one body did in a battle, in a few words, and whether it earns them a mark. */
export function deed(scenario: Scenario, recording: Recording, own: number[]): { what: string; earns: boolean } {
  const { units } = scenario;
  const { frames, happenings } = recording;
  const men = (list: number[]) => list.reduce((n, u) => n + units[u].men, 0);
  const breaks = happenings.filter((h) => h.kind === "break");
  const lost = breaks.filter((h) => own.includes(h.unit)).map((h) => h.unit);
  const ran = men(lost) * 2 > men(own);
  const fought = frames.some((frame) => own.some((u) => FIGHTS.includes(frame[u].doing)));

  // Only the blows that decided the battle are remembered as such.
  const round = moments(scenario, recording)
    .filter((m) => m.blow === "rear" || m.blow === "flank")
    .flatMap((m) => happenings.filter((h) => h.kind === m.blow && own.includes(h.unit) && m.struck.includes(h.foe)))[0];
  const beaten = breaks.filter((h) => own.includes(h.foe)).map((h) => h.unit);
  const names = [...new Set(beaten.map((u) => nameOf(scenario, u)))].sort((a, b) => weight(b) - weight(a));
  function weight(name: string) {
    return men(beaten.filter((u) => nameOf(scenario, u) === name));
  }
  const did = round ? `Struck ${nameOf(scenario, round.foe)} ${round.kind === "rear" ? "from behind" : "in the flank"}` : names.length ? `Broke ${names.slice(0, 2).join(" and ")}` : "";
  const what = did ? (ran ? `${did}, then broke` : did) : ran ? "Broke and ran" : fought ? HELD : STOOD;
  return { what, earns: fought && !ran };
}
