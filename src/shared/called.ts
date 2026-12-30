/** A name as it stands inside a sentence: "Legions, left" becomes "the legions on the left". */
export function called(name: string): string {
  if (/^The /.test(name)) return name.replace(/^The /, "the ");
  const [body, place] = name.split(", "), plain = body.replace(/^(Legions?|Horse|Centre|Front|Rear|Right|Left|Camels|Lancers|Cataphracts|Velites|Triarii|Slingers|Archers|Light|Allied|Legionaries|Cohorts|Foot|Hoplites|Second|Men|(?:First|Third|Fourth|Fifth|Sixth)(?= ))\b/, (w) => w.toLowerCase());
  const where = place?.endsWith(" wing") || place === "left" || place === "right" ? ` on the ${place}` : place === "centre" ? " in the centre" : place ? `, ${place}` : "";
  return `${/^\w+'s /.test(plain) ? "" : "the "}${plain}${where}`;
}

/** The same words at the start of a sentence. */
export const capital = (t: string): string => t[0].toUpperCase() + t.slice(1);

const PLACE = /^(?:([Ff]ront|[Rr]ear|[Cc]entre|[Ll]eft|[Rr]ight)|(?:First|Second|Third|Fourth|Fifth|Sixth)(?= [A-Z])) (?!(?:side )?of\b)/;
/** The words of place before a name, and the rest of it: "Front right" and "Medes". */
function parted(name: string): { place: string[]; body: string } {
  const place: string[] = [];
  let body = name;
  for (let m = PLACE.exec(body); m; m = PLACE.exec(body)) {
    if (m[1]) place.push(m[1].toLowerCase());
    body = body.slice(m[0].length);
  }
  return { place, body };
}

/** Whether two names tell apart parts of one body of men, such as its front and its rear. */
export const kin = (a: string, b: string): boolean => a === b || parted(a).body === parted(b).body;

/** One name for several that are `kin`, with only the words of place they share: "Right Medes" for the front right and the rear right ones. */
export function together(names: string[]): string {
  if (names.every((n) => n === names[0])) return names[0];
  const all = names.map(parted);
  return capital([...all[0].place.filter((w) => all.every((n) => n.place.includes(w))), all[0].body].join(" "));
}
