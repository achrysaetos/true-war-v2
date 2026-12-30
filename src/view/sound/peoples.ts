import type { Call, HornName } from "./synth/brass.ts";
import type { CryStyle } from "./synth/voice.ts";

export interface People {
  cry: CryStyle;
  horn: (call: Call) => HornName | "drums";
  /** Beats drums all over the field, and not only for a call. */
  drums?: boolean;
}

/**
 * Evidence, from firmest to weakest.
 * Rome: Polybius (1.34) has Romans clash shields and spears and shout before they advance. Vegetius gives the tuba the charge and
 *   the retreat and the cornu the standards; he wrote centuries later. Rome's Italian allies served beside the legions, so they
 *   get the same shout, and the tuba alone so that the two can be told apart. That is inferred.
 * Gauls: Polybius (2.29) describes countless horns and a whole host shouting at Telamon, nine years before Cannae.
 * Parthians: Plutarch (Crassus 23) says they used no horns or trumpets but hollow drums of stretched hide hung with bronze bells,
 *   beaten in many places at once, a low and dreadful tone between a beast's roar and thunder. The cry is a guess.
 * Indians: Curtius (8.14.10) has Porus's men beat drums where others blow trumpets. The cry is a guess.
 * Greeks: Aeschylus, who fought the Persians, has a sung paean, then the blare of a trumpet (Persians 388 to 397).
 * Macedonians: the war cry to Enyalius, "alalalai", which Arrian gives them; how it was sung is a guess.
 * Persians: a long bronze trumpet was found at Persepolis. The cry is a guess: many nations, and no one beat.
 * Germans: Tacitus (Germania 3) says they roared behind shields held to the mouth, harsh and broken, so that it swelled. The horn is a guess.
 * Iberians, Balearic slingers, Libyans, Carthaginians, Numidians, Thracians, Saka: instruments and cries here are guesses, chosen so
 *   that each people can be told apart by ear. Some borrow the voice of a neighbor.
 */
const PEOPLES = {
  roman: { cry: "roman", horn: (call) => (call === "charge" || call === "withdraw" ? "tuba" : "cornu") },
  italian: { cry: "roman", horn: () => "tuba" },
  gaul: { cry: "gaul", horn: () => "carnyx" },
  thracian: { cry: "gaul", horn: () => "tuba" },
  iberian: { cry: "iberian", horn: () => "clayHorn" },
  libyan: { cry: "libyan", horn: () => "longTrumpet" },
  numidian: { cry: "numidian", horn: () => "longTrumpet" },
  greek: { cry: "greek", horn: () => "tuba" },
  macedonian: { cry: "macedonian", horn: () => "tuba" },
  persian: { cry: "persian", horn: () => "longTrumpet" },
  saka: { cry: "parthian", horn: () => "longTrumpet" },
  parthian: { cry: "parthian", horn: () => "drums", drums: true },
  indian: { cry: "numidian", horn: () => "drums", drums: true },
  german: { cry: "german", horn: () => "clayHorn" },
} satisfies Record<string, People>;

/** The kinds of soldier who sound like each people. The year at the end of a name is left out where it makes no difference. */
const KIN: Record<keyof typeof PEOPLES, string> = {
  roman: "roman legionary triarius veles roman-horse recruit runner pompeian pompeian-veteran pompeian-horse auxiliary servant pack-mule scorpion",
  italian: "italian allied-horse italian-horse bruttian ally light-foot foot-archer eastern-horse-48 archer slinger",
  gaul: "gaul gaul-town gaul-archer punic-horse gallic-horse auxiliary-horse ligurian",
  thracian: "thracian agrianian paeonian odrysian-horse",
  iberian: "iberian balearic",
  libyan: "libyan libyan-levy spearman punic-citizen punic-citizen-horse war-elephant",
  numidian: "numidian numidian-ally numidian-foot moor elephant",
  greek: "greek spartan spartiate lacedaemonian perioikos helot laconian-horse thespian theban sacred-band boeotian theban-horse plataean athenian athenian-archer hoplite peloponnesian allied-horse-371 peltast hired-peltast thessalian greek-horse old-mercenary hired-greek kings-greek cretan ally-greek",
  macedonian: "macedonian phalangite hypaspist companion lancer macedonian-archer macedonian-horse bronze-shield white-shield agema",
  persian: "persian immortal picked mede cissian cardaces apple-bearer kinsman persian-horse cappadocian-horse mardian bowman levy levy-foot scythed-chariot",
  saka: "saka saka-horse bactrian bactrian-horse dahae eastern-horse",
  parthian: "parthian horse-archer cataphract arrow-camel",
  indian: "indian indian-archer indian-foot indian-horse indian-elephant indian-chariot taxila-archer taxila-foot",
  german: "german german-noble german-youth german-horse",
};
const SOUND_OF = new Map(Object.entries(KIN).flatMap(([people, kinds]) => kinds.split(" ").map((kind): [string, People] => [kind, PEOPLES[people as keyof typeof PEOPLES]])));
const STRANGER: People = PEOPLES.italian;

/** The color they wear, as in `gaul~red`, makes no sound. */
function known(name: string): People | undefined {
  const [kind] = name.split("~");
  return SOUND_OF.get(kind) ?? SOUND_OF.get(kind.replace(/-\d+$/, ""));
}
export const isKnown = (name: string) => known(name) !== undefined;
export const peopleOf = (name: string): People => known(name) ?? STRANGER;
