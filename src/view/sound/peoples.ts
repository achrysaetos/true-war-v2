import type { Call, HornName } from "./synth/brass.ts";
import type { CryStyle } from "./synth/voice.ts";

export interface People {
  cry: CryStyle;
  horn: (call: Call) => HornName;
}

/**
 * Evidence, from firmest to weakest.
 * Rome: Polybius (1.34) has Romans clash shields and spears and shout before they advance. Vegetius gives the tuba the charge and
 *   the retreat and the cornu the standards; he wrote centuries later. Rome's Italian allies served beside the legions, so they
 *   get the same shout, and the tuba alone so that the two can be told apart. That is inferred.
 * Gauls: Polybius (2.29) describes countless horns and a whole host shouting at Telamon, nine years before Cannae.
 * Greeks: Aeschylus, who fought the Persians, has a sung paean, then the blare of a trumpet (Persians 388 to 397).
 * Iberians, Balearic slingers, Libyans, Carthaginians, Numidians: instruments and cries here are guesses, chosen so that each
 *   people can be told apart by ear. The islanders borrow the Iberian voice and the Carthaginians that of their Libyans.
 */
const PEOPLES: Record<string, People> = {
  roman: { cry: "roman", horn: (call) => (call === "charge" || call === "withdraw" ? "tuba" : "cornu") },
  italian: { cry: "roman", horn: () => "tuba" },
  gaul: { cry: "gaul", horn: () => "carnyx" },
  iberian: { cry: "iberian", horn: () => "clayHorn" },
  balearic: { cry: "iberian", horn: () => "clayHorn" },
  libyan: { cry: "libyan", horn: () => "longTrumpet" },
  carthaginian: { cry: "libyan", horn: () => "longTrumpet" },
  numidian: { cry: "numidian", horn: () => "longTrumpet" },
  greek: { cry: "greek", horn: () => "tuba" },
};
/** Kinds of soldier who sound like their people. */
const KIN: Record<string, string> = { legionary: "roman", triarius: "roman", veles: "roman", "roman-horse": "roman", "allied-horse": "italian", "punic-horse": "gaul", spearman: "libyan" };
for (const kind in KIN) PEOPLES[kind] = PEOPLES[KIN[kind]];
const STRANGER: People = { cry: "roman", horn: () => "tuba" };

export const isKnown = (people: string) => Object.hasOwn(PEOPLES, people);
/** The color they wear, as in `gaul~red`, makes no sound. */
export function peopleOf(name: string): People {
  const [people] = name.split("~");
  return isKnown(people) ? PEOPLES[people] : STRANGER;
}
