import type { Soldier } from "../battles/drawn-up.ts";

/** A name at the beginning of a line. */
export const titled = (name: string) => name[0].toUpperCase() + name.slice(1);

/**
 * What a battle of the player's own calls each sort of soldier in the middle of a sentence, and how they compare on equal ground, 1 when left out. The
 * battles of history set their own quality, which also stands for what the ground did there.
 */
export const SOLDIERS: Record<Soldier, { name: string; quality?: number }> = {
  legionary: { name: "legionaries" },
  triarius: { name: "triarii" },
  libyan: { name: "Libyan veterans" },
  gaul: { name: "Gallic warriors" },
  iberian: { name: "Iberian swordsmen" },
  veles: { name: "velites" },
  spearman: { name: "light spearmen" },
  balearic: { name: "Balearic slingers" },
  "roman-horse": { name: "Roman cavalry" },
  "allied-horse": { name: "Italian cavalry" },
  "punic-horse": { name: "Gallic and Iberian cavalry" },
  numidian: { name: "Numidian horsemen" },
  spartan: { name: "Spartans", quality: 1.3 },
  thespian: { name: "Thespian hoplites", quality: 1.05 },
  theban: { name: "Theban hoplites", quality: 0.95 },
  hoplite: { name: "Peloponnesian hoplites" },
  helot: { name: "helots", quality: 0.5 },
  mede: { name: "Medes", quality: 0.95 },
  cissian: { name: "Cissians", quality: 0.95 },
  persian: { name: "Persians", quality: 1.05 },
  immortal: { name: "Immortals", quality: 1.25 },
  saka: { name: "Sacae", quality: 1 },
  "legionary-53": { name: "legionaries" },
  "light-foot-53": { name: "light infantry" },
  "foot-archer-53": { name: "foot archers" },
  "gallic-horse-53": { name: "Gallic cavalry" },
  "allied-horse-53": { name: "Allied cavalry" },
  "horse-archer": { name: "Parthian horse archers" },
  cataphract: { name: "cataphracts" },
  "arrow-camel": { name: "camels with arrows" },
};
