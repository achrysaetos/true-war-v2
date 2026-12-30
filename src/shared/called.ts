import type { Kind } from "./types.ts";

/** What a player calls each kind. Those left out are plain from their names. */
export const KIND: Partial<Record<Kind, string>> = {
  heavy: "heavy foot", light: "light foot", spears: "spearmen", skirmisher: "skirmishers", cavalry: "horse", lightCavalry: "light horse",
  horseArcher: "horse archers", lancer: "lancers", bowmen: "archers", pikes: "pikemen",
};

/** Words that begin a name but are no names themselves. One to a line, so that two battles can add theirs at once. */
const PLAIN = [
  "(?:First|Third|Fourth|Fifth|Sixth)(?= )",
  "Allied",
  "Allies",
  "Archers",
  "Auxiliary",
  "Baggage",
  "Camels",
  "Camp",
  "Cataphracts",
  "Centre",
  "Chariots",
  "Citizens",
  "Cohorts",
  "Elephants",
  "Foot",
  "Front",
  "Guards?",
  "Hired",
  "Hoplites",
  "Horse",
  "Inland(?= wing)",
  "Inner",
  "Javelin(?= men)",
  "Lancers",
  "Left",
  "Legionaries",
  "Legions?",
  "Levies",
  "Light",
  "Men",
  "Middle",
  "Outer",
  "Phalanx",
  "Picked",
  "Pikes(?= )",
  "Rear",
  "Right",
  "Royal",
  "Scorpions",
  "Scythed",
  "Sea(?= wing)",
  "Second",
  "Shield-bearers",
  "Slingers",
  "Triarii",
  "Tribe",
  "Young",
  "Velites",
];
const BEGINS = new RegExp(`^(${PLAIN.join("|")})\\b`);

/** A name as it stands inside a sentence: "Legions, left" becomes "the legions on the left". */
export function called(name: string): string {
  if (/^The /.test(name)) return name.replace(/^The /, "the ");
  const [body, place] = name.split(", "), plain = body.replace(BEGINS, (w) => w.toLowerCase());
  const where = place?.endsWith(" wing") || place === "left" || place === "right" ? ` on the ${place}` : place === "centre" || place === "east" || place === "west" ? ` in the ${place}` : place ? `, ${place}` : "";
  return `${/^\w+('s | and his )/.test(plain) ? "" : "the "}${plain}${where}`;
}

/** The same words at the start of a sentence. */
export const capital = (t: string): string => t[0].toUpperCase() + t.slice(1);

/** Whose something is, inside a sentence: "Rome's", "the Greeks'". */
export const whose = (army: string): string => army.replace(/^The /, "the ") + (/^The .*s$/.test(army) ? "'" : "'s");
