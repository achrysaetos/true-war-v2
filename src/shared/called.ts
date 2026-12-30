/** A name as it stands inside a sentence: "Legions, left" becomes "the legions on the left". */
export function called(name: string): string {
  if (/^The /.test(name)) return name.replace(/^The /, "the ");
<<<<<<< HEAD
  const [body, place] = name.split(", "), plain = body.replace(/^(Legions?|Horse|Centre|Front|Rear|Right|Left|Camels|Lancers|Cataphracts|Velites|Triarii|Slingers|Archers|Light|Allied|Legionaries|Cohorts|Foot|Hoplites|Second|Men|Phalanx|Guards?|Chariots|Elephants|(?:First|Third|Fourth|Fifth|Sixth)(?= ))\b/, (w) => w.toLowerCase());
=======
  const [body, place] = name.split(", "), plain = body.replace(/^(Legions?|Horse|Centre|Front|Rear|Right|Left|Camels|Lancers|Cataphracts|Velites|Triarii|Slingers|Archers|Light|Allied|Legionaries|Cohorts|Foot|Hoplites|Second|Men|Phalanx|Guards?|Chariots|Elephants|Inner|Outer|Allies|Tribe|(?:First|Third|Fourth|Fifth|Sixth)(?= ))\b/, (w) => w.toLowerCase());
>>>>>>> 8452fcb394bdaccfd4223811f98a3c0918f5acff
  const where = place?.endsWith(" wing") || place === "left" || place === "right" ? ` on the ${place}` : place === "centre" ? " in the centre" : place ? `, ${place}` : "";
  return `${/^\w+'s /.test(plain) ? "" : "the "}${plain}${where}`;
}

/** The same words at the start of a sentence. */
export const capital = (t: string): string => t[0].toUpperCase() + t.slice(1);
