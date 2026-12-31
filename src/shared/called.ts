import type { Kind } from "./types.ts";

/** What a player calls each kind. Those left out are plain from their names. */
export const KIND: Partial<Record<Kind, string>> = {
  heavy: "heavy infantry", light: "light infantry", spears: "spearmen", skirmisher: "skirmishers", cavalry: "cavalry", lightCavalry: "light cavalry",
  horseArcher: "horse archers", lancer: "lancers", bowmen: "archers", pikes: "pikemen",
};

/** Words that begin a name but are no names themselves. One to a line, so that two battles can add theirs at once. */
const PLAIN = [
  "(?:First|Third|Fourth|Fifth|Sixth)(?= )",
  "Allied",
  "Allies",
  "Archers",
  "Army(?= of)",
  "Auxiliar(?:y|ies)",
  "Baggage",
  "Camels",
  "Camp",
  "Cataphracts",
  "Cavalry",
  "Centre",
  "Chariots",
  "Citizens",
  "Cohorts",
  "Elephants",
  "Front",
  "Guards?",
  "Hired",
  "Hoplites",
  "Horse(?= archers)",
  "Infantry",
  "Inland(?= wing)",
  "Inner",
  "Javelin(?=[ -]men)",
  "Lancers",
  "Last(?= )",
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
  "Runners",
  "Scorpions",
  "Scythed",
  "Sea(?= wing)",
  "Second",
  "Servants",
  "Shield-bearers",
  "Slingers",
  "Triarii",
  "Tribe",
  "Young",
  "Velites",
];
const BEGINS = new RegExp(`^(${PLAIN.join("|")})\\b`);

/** A name as it stands inside a sentence: "Legions, left" becomes "the legions on the left", and "Tenth legion, second line" becomes "the second line of the Tenth legion". */
export function called(name: string): string {
  const [body, place] = name.replace(/^The /, "the ").split(", "), plain = body.replace(BEGINS, (w) => w.toLowerCase());
  const it = `${/^(the |\w+('s | and his ))/.test(plain) ? "" : "the "}${plain}`;
  if (!place) return it;
  if (place.endsWith(" wing") || place === "left" || place === "right") return `${it} on the ${place}`;
  return place === "centre" || place === "east" || place === "west" ? `${it} in the ${place}` : `the ${place} of ${it}`;
}

/** The same words at the start of a sentence. */
export const capital = (t: string): string => t[0].toUpperCase() + t.slice(1);

/** Whose something is, inside a sentence: "Rome's", "the Greeks'". */
export const whose = (army: string): string => army.replace(/^The /, "the ") + (/^The .*s$/.test(army) ? "'" : "'s");
