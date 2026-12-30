import type { Soldier } from "../battles/drawn-up.ts";

/**
 * What a battle of the player's own calls each sort of soldier, and how they compare on equal ground, 1 when left out. The
 * battles of history set their own quality, which also stands for what the ground did there.
 */
export const SOLDIERS: Record<Soldier, { name: string; quality?: number }> = {
  legionary: { name: "Legionaries" },
  triarius: { name: "Triarii" },
  libyan: { name: "Libyan veterans" },
  gaul: { name: "Gallic warriors" },
  iberian: { name: "Iberian swordsmen" },
  veles: { name: "Velites" },
  spearman: { name: "Light spearmen" },
  balearic: { name: "Balearic slingers" },
  "roman-horse": { name: "Roman cavalry" },
  "allied-horse": { name: "Italian cavalry" },
  "punic-horse": { name: "Gallic and Iberian cavalry" },
  numidian: { name: "Numidian horsemen" },
  spartan: { name: "Spartans", quality: 1.3 },
  thespian: { name: "Thespian hoplites", quality: 1.05 },
  theban: { name: "Theban hoplites", quality: 0.95 },
  hoplite: { name: "Peloponnesian hoplites" },
  helot: { name: "Helots", quality: 0.5 },
  mede: { name: "Medes", quality: 0.95 },
  cissian: { name: "Cissians", quality: 0.95 },
  persian: { name: "Persians", quality: 1.05 },
  immortal: { name: "Immortals", quality: 1.25 },
  saka: { name: "Sacae", quality: 1 },
  "legionary-53": { name: "Legionaries" },
  "light-foot-53": { name: "Light infantry" },
  "foot-archer-53": { name: "Foot archers" },
  "gallic-horse-53": { name: "Gallic cavalry" },
  "allied-horse-53": { name: "Allied cavalry" },
  "horse-archer": { name: "Parthian horse archers" },
  cataphract: { name: "Cataphracts" },
  "arrow-camel": { name: "Camels with arrows" },
};
