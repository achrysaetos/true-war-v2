import { forward, layout } from "../shared/formation.ts";
import type { Armour, Companies, Kind, Order, Plan, Shield, Side, Unit, Vec } from "../shared/types.ts";

export const v = (x: number, y: number): Vec => ({ x, y });

/** What sets one people's men apart from others of their kind, all of it from version 1's data/kinds.json, which names the evidence for each.
 * They count for skill: how long they have served (ordinary when left out), whether they were trained to arms from boyhood, and whether they were picked
 * out of the rest. Armour and shield are given where they differ from what is usual for the kind. */
interface Man {
  kind: Kind;
  /** Real metres each man takes in his ranks, as version 1 had them. */
  spacing: [number, number];
  /** A beast is worth many men to the rules. */
  worth?: number;
  service?: keyof typeof SKILL.service;
  youth?: true;
  picked?: true;
  armour?: Armour;
  shield?: Shield;
}

/** Skill runs from 0.8 to 1.4, and the same men have the same in every battle. */
const SKILL = { service: { none: 0.8, ordinary: 1, season: 1.1, years: 1.2 }, youth: 0.1, picked: 0.1 };
export const skill = ({ service = "ordinary", youth, picked }: Man) => Math.round(100 * (SKILL.service[service] + (youth ? SKILL.youth : 0) + (picked ? SKILL.picked : 0))) / 100;

export const MEN = {
  legionary: { kind: "heavy", spacing: [0.95, 1.3], service: "season" },
  triarius: { kind: "heavy", spacing: [0.95, 1.3], service: "season" },
  libyan: { kind: "heavy", spacing: [0.95, 1.3], service: "years" },
  gaul: { kind: "light", spacing: [0.98, 1.4], service: "season" },
  iberian: { kind: "light", spacing: [0.98, 1.4], service: "years" },
  veles: { kind: "skirmisher", spacing: [2.4, 2.8], service: "season" },
  spearman: { kind: "skirmisher", spacing: [2.6, 3], service: "years" },
  balearic: { kind: "skirmisher", spacing: [2.6, 3], service: "years", youth: true },
  "roman-horse": { kind: "cavalry", spacing: [1.7, 3.4], service: "season", armour: "good" },
  "allied-horse": { kind: "cavalry", spacing: [1.7, 3.4], service: "season" },
  "punic-horse": { kind: "cavalry", spacing: [1.7, 3.4], service: "season" },
  numidian: { kind: "lightCavalry", spacing: [2.8, 4.4], service: "years", youth: true },
  spartan: { kind: "spears", spacing: [0.92, 1.3], service: "years", youth: true, picked: true },
  thespian: { kind: "spears", spacing: [0.92, 1.3] },
  theban: { kind: "spears", spacing: [0.92, 1.3] },
  hoplite: { kind: "spears", spacing: [0.92, 1.3] },
  helot: { kind: "light", spacing: [1.8, 2.2], service: "none", shield: "small" },
  mede: { kind: "light", spacing: [0.95, 1.4], armour: "light", shield: "small" },
  cissian: { kind: "light", spacing: [0.95, 1.4], armour: "light", shield: "small" },
  persian: { kind: "light", spacing: [0.95, 1.4], youth: true, armour: "light", shield: "small" },
  immortal: { kind: "light", spacing: [0.95, 1.4], service: "years", youth: true, picked: true, armour: "light", shield: "small" },
  saka: { kind: "light", spacing: [0.95, 1.4], youth: true, shield: "small" },
  "legionary-53": { kind: "heavy", spacing: [0.95, 1.3], service: "season" },
  "light-foot-53": { kind: "skirmisher", spacing: [2.4, 2.8] },
  "foot-archer-53": { kind: "skirmisher", spacing: [1.8, 2.2], shield: "none" },
  "gallic-horse-53": { kind: "cavalry", spacing: [1.7, 3.4], service: "years", armour: "none" },
  "allied-horse-53": { kind: "cavalry", spacing: [1.7, 3.4] },
  "horse-archer": { kind: "horseArcher", spacing: [3.2, 4.8], youth: true },
  cataphract: { kind: "lancer", spacing: [1.6, 3.4], youth: true },
  "legionary-168": { kind: "heavy", spacing: [0.95, 1.3], service: "season" },
  "triarius-168": { kind: "heavy", spacing: [0.95, 1.3], service: "season" },
  "ally-168": { kind: "heavy", spacing: [0.95, 1.3], service: "season" },
  "veles-168": { kind: "skirmisher", spacing: [2.4, 2.8], service: "season" },
  "ligurian-168": { kind: "light", spacing: [0.98, 1.4], service: "years" },
  "ally-greek-168": { kind: "heavy", spacing: [0.98, 1.4], service: "years", armour: "light" },
  "numidian-foot": { kind: "skirmisher", spacing: [2.6, 3] },
  "numidian-ally": { kind: "lightCavalry", spacing: [2.8, 4.4], youth: true },
  "roman-horse-168": { kind: "cavalry", spacing: [1.7, 3.4], service: "season", armour: "good" },
  "elephant-168": { kind: "elephants", spacing: [12, 14], worth: 14 },
  "bronze-shield-168": { kind: "pikes", spacing: [0.92, 0.95], service: "years" },
  "white-shield-168": { kind: "pikes", spacing: [0.92, 0.95], service: "years" },
  "agema-168": { kind: "pikes", spacing: [0.92, 0.95], service: "years", picked: true, armour: "good" },
  "thracian-168": { kind: "light", spacing: [1.1, 1.5], service: "years", shield: "small" },
  "paeonian-168": { kind: "light", spacing: [1.9, 2.3], service: "years", shield: "small" },
  "gaul-168": { kind: "light", spacing: [0.98, 1.4], service: "years" },
  "cretan-168": { kind: "bowmen", spacing: [1.8, 2.2], service: "years", youth: true },
  "odrysian-horse-168": { kind: "cavalry", spacing: [1.7, 3.4], service: "years", armour: "none", shield: "none" },
  "macedonian-horse-168": { kind: "cavalry", spacing: [1.7, 3.4], service: "years", armour: "good", shield: "none" },
  "legionary-48": { kind: "heavy", spacing: [0.95, 1.3], service: "years" },
  "recruit-48": { kind: "heavy", spacing: [0.95, 1.3], service: "season" },
  "gallic-horse-48": { kind: "cavalry", spacing: [1.7, 3.4], service: "years", armour: "none" },
  "runner-48": { kind: "skirmisher", spacing: [2.4, 2.8], service: "years" },
  "pompeian-48": { kind: "heavy", spacing: [0.95, 1.3], service: "season" },
  "pompeian-veteran-48": { kind: "heavy", spacing: [0.95, 1.3], service: "years" },
  "pompeian-horse-48": { kind: "cavalry", spacing: [1.7, 3.4], service: "season" },
  "eastern-horse-48": { kind: "cavalry", spacing: [1.7, 3.4], service: "season", armour: "none" },
  "archer-48": { kind: "skirmisher", spacing: [1.8, 2.2], service: "season", shield: "none" },
  "slinger-48": { kind: "skirmisher", spacing: [2.6, 3], service: "season" },
  "legionary-52": { kind: "heavy", spacing: [0.95, 1.3], service: "years" },
  scorpion: { kind: "engines", spacing: [3, 3], worth: 10, service: "years" },
  "german-horse-52": { kind: "cavalry", spacing: [1.7, 3.4], armour: "none" },
  "gaul-52": { kind: "light", spacing: [0.98, 1.4] },
  "gaul-town-52": { kind: "light", spacing: [0.98, 1.4], service: "season" },
  "gaul-archer-52": { kind: "bowmen", spacing: [1.8, 2.2] },
  "legionary-9": { kind: "heavy", spacing: [0.95, 1.3], service: "years" },
  "auxiliary-9": { kind: "heavy", spacing: [0.95, 1.35], service: "years" },
  "auxiliary-horse-9": { kind: "cavalry", spacing: [1.7, 3.4], service: "years" },
  "pack-mule": { kind: "baggage", spacing: [2.4, 4.2], service: "none" },
  "servant-9": { kind: "baggage", spacing: [1.6, 2.2], service: "none" },
  german: { kind: "light", spacing: [1, 1.4] },
  "german-noble": { kind: "light", spacing: [1, 1.4], service: "years", armour: "light" },
  "german-youth": { kind: "skirmisher", spacing: [1.9, 2.3] },
  "athenian-490": { kind: "spears", spacing: [0.92, 1.3] },
  "plataean-490": { kind: "spears", spacing: [0.92, 1.3] },
  "mede-490": { kind: "bowmen", spacing: [0.95, 1.4], service: "season", armour: "light", shield: "small" },
  "saka-490": { kind: "bowmen", spacing: [0.95, 1.4], service: "season", youth: true, shield: "small" },
  "persian-490": { kind: "bowmen", spacing: [0.95, 1.4], service: "season", youth: true, armour: "light", shield: "small" },
  "cissian-490": { kind: "bowmen", spacing: [0.95, 1.4], service: "season", armour: "light", shield: "small" },
  "persian-horse-490": { kind: "horseArcher", spacing: [1.8, 3.4], service: "season", youth: true, armour: "light" },
  "theban-371": { kind: "spears", spacing: [0.92, 1.3], service: "years" },
  "sacred-band-371": { kind: "spears", spacing: [0.92, 1.3], service: "years", picked: true },
  "boeotian-371": { kind: "spears", spacing: [0.92, 1.3] },
  "theban-horse-371": { kind: "cavalry", spacing: [1.7, 3.4], service: "years", shield: "none" },
  "spartiate-371": { kind: "spears", spacing: [0.92, 1.3], service: "years", youth: true },
  "lacedaemonian-371": { kind: "spears", spacing: [0.92, 1.3], service: "years" },
  "peloponnesian-371": { kind: "spears", spacing: [0.92, 1.3] },
  "laconian-horse-371": { kind: "cavalry", spacing: [1.7, 3.4], service: "none", shield: "none" },
  "allied-horse-371": { kind: "cavalry", spacing: [1.7, 3.4], shield: "none" },
  "peltast-371": { kind: "skirmisher", spacing: [1.8, 2.2] },
  "hired-peltast-371": { kind: "skirmisher", spacing: [1.8, 2.2], service: "years" },
  "spartan-479": { kind: "spears", spacing: [0.92, 1.3], service: "years", youth: true },
  "perioikos-479": { kind: "spears", spacing: [0.92, 1.3] },
  "athenian-archer-479": { kind: "skirmisher", spacing: [1.8, 2.2], shield: "none" },
  "helot-479": { kind: "skirmisher", spacing: [1.8, 2.2], service: "none" },
  "persian-479": { kind: "bowmen", spacing: [0.95, 1.4], service: "season", youth: true, armour: "light", shield: "small" },
  "picked-479": { kind: "bowmen", spacing: [0.95, 1.4], service: "years", youth: true, picked: true, armour: "light", shield: "small" },
  "mede-479": { kind: "bowmen", spacing: [0.95, 1.4], service: "season", armour: "light", shield: "small" },
  "bactrian-479": { kind: "bowmen", spacing: [0.95, 1.4], service: "season" },
  "indian-479": { kind: "bowmen", spacing: [0.95, 1.4], service: "season" },
  "saka-479": { kind: "bowmen", spacing: [0.95, 1.4], service: "season", youth: true, shield: "small" },
  "persian-horse-479": { kind: "horseArcher", spacing: [1.8, 3.4], service: "season", youth: true, armour: "light" },
  "saka-horse-479": { kind: "horseArcher", spacing: [1.8, 3.4], service: "season", youth: true, armour: "light" },
  "theban-479": { kind: "spears", spacing: [0.92, 1.3] },
  "thessalian-479": { kind: "spears", spacing: [0.92, 1.3] },
  "theban-horse-479": { kind: "cavalry", spacing: [1.7, 3.4], shield: "none" },
  "arrow-camel": { kind: "camels", spacing: [5, 6], service: "none" },
  companion: { kind: "cavalry", spacing: [1.7, 3.2], service: "years", armour: "good", shield: "none" },
  hypaspist: { kind: "heavy", spacing: [0.92, 1.2], service: "years", picked: true },
  phalangite: { kind: "pikes", spacing: [1, 1], service: "years" },
  thessalian: { kind: "cavalry", spacing: [1.7, 3.4], service: "years", armour: "good", shield: "none" },
  "greek-horse": { kind: "cavalry", spacing: [1.7, 3.4], service: "season", armour: "good", shield: "none" },
  lancer: { kind: "cavalry", spacing: [1.8, 3.4], service: "years", armour: "none", shield: "none" },
  agrianian: { kind: "skirmisher", spacing: [1.9, 2.3], service: "years" },
  "macedonian-archer": { kind: "skirmisher", spacing: [1.8, 2.2], service: "years", shield: "none" },
  "old-mercenary": { kind: "spears", spacing: [0.92, 1.3], service: "years" },
  thracian: { kind: "light", spacing: [1.2, 1.6], service: "years", shield: "small" },
  "saka-horse": { kind: "cavalry", spacing: [1.9, 3.6], youth: true, armour: "good", shield: "none" },
  "bactrian-horse": { kind: "cavalry", spacing: [1.8, 3.4], armour: "good", shield: "none" },
  "persian-horse": { kind: "cavalry", spacing: [1.8, 3.4], youth: true, armour: "good" },
  "cappadocian-horse": { kind: "cavalry", spacing: [1.8, 3.4] },
  kinsman: { kind: "cavalry", spacing: [1.7, 3.3], service: "years", youth: true, picked: true, armour: "good" },
  "apple-bearer": { kind: "spears", spacing: [0.95, 1.3], service: "years", picked: true, shield: "small" },
  "kings-greek": { kind: "spears", spacing: [0.92, 1.3], service: "years" },
  mardian: { kind: "skirmisher", spacing: [1.4, 1.8], shield: "none" },
  "levy-foot": { kind: "light", spacing: [1, 1.5], shield: "small" },
  "thessalian-333": { kind: "cavalry", spacing: [1.7, 3.4], service: "season", armour: "good", shield: "none" },
  "thracian-333": { kind: "light", spacing: [1.2, 1.6], service: "season", shield: "small" },
  "hired-greek-333": { kind: "spears", spacing: [0.92, 1.3], service: "season" },
  "persian-horse-333": { kind: "cavalry", spacing: [1.8, 3.4], youth: true, armour: "good", shield: "none" },
  "kinsman-333": { kind: "cavalry", spacing: [1.7, 3.3], service: "years", youth: true, picked: true, armour: "good", shield: "none" },
  "kings-greek-333": { kind: "spears", spacing: [0.92, 1.3], service: "season" },
  cardaces: { kind: "light", spacing: [0.95, 1.4], youth: true, armour: "light", shield: "small" },
  "bowman-333": { kind: "bowmen", spacing: [1.8, 2.2] },
  "levy-333": { kind: "light", spacing: [1, 1.5], shield: "small" },
  dahae: { kind: "horseArcher", spacing: [1.9, 3.6], youth: true },
  "eastern-horse": { kind: "cavalry", spacing: [1.8, 3.4], service: "season", shield: "none" },
  "taxila-foot": { kind: "light", spacing: [1, 1.4], shield: "small" },
  "taxila-archer": { kind: "bowmen", spacing: [1.2, 1.6] },
  "indian-foot": { kind: "light", spacing: [1, 1.4], service: "season", shield: "small" },
  "indian-archer": { kind: "bowmen", spacing: [1.2, 1.6], service: "season" },
  "indian-horse": { kind: "cavalry", spacing: [1.8, 3.4], service: "season", youth: true, armour: "none" },
  "indian-chariot": { kind: "lightCavalry", spacing: [12, 14], service: "season", armour: "light", shield: "none" },
  "indian-elephant": { kind: "elephants", spacing: [14, 14], worth: 14, service: "season" },
  "scythed-chariot": { kind: "chariots", spacing: [12, 14] },
  "legionary-202": { kind: "heavy", spacing: [0.95, 1.3], service: "years" },
  "libyan-218": { kind: "heavy", spacing: [0.95, 1.3], service: "years", armour: "light" },
  "italian-horse-202": { kind: "cavalry", spacing: [1.7, 3.4], service: "years" },
  "war-elephant": { kind: "elephants", spacing: [12, 14], worth: 14 },
  moor: { kind: "skirmisher", spacing: [2.6, 3] },
  ligurian: { kind: "light", spacing: [0.98, 1.4], service: "years" },
  "punic-citizen": { kind: "heavy", spacing: [0.95, 1.3], armour: "light" },
  "libyan-levy": { kind: "heavy", spacing: [0.95, 1.3], armour: "light" },
  bruttian: { kind: "heavy", spacing: [0.95, 1.3], service: "years" },
  "punic-citizen-horse": { kind: "cavalry", spacing: [1.7, 3.4] },
} satisfies Record<string, Man>;
export type Soldier = keyof typeof MEN;

/** A division as version 1 drew it up: lines of equal companies behind each other. Lengths are real metres. */
export interface Division {
  side: Side;
  group: string;
  /** Who stands in the first company of a line, the second and so on, over and over. */
  of: Soldier[];
  /** The middle of its front, and the way it faces. */
  at: Vec;
  facing: number;
  abreast: number;
  files: number;
  ranks: number;
  gap: number;
  /** Lines, and metres from the front of one to the front of the next. */
  lines?: number;
  back?: number;
  /** Metres the middle of the line stands ahead of its ends. */
  bow?: number;
  /** Horse that rides in wedges, each company with its point ahead. */
  wedge?: true;
  /** The units it is played as, from its left to its right, by how many companies of a line each has. */
  units: { id: string; name: string; abreast: number }[];
}

/** Cuts a division into units that together stand exactly as it did, on a field where `scale` real metres are one. `corner` is the real place of the field's lower left corner. */
export function drawUp(d: Division, scale: number, corner: Vec): { unit: Unit; at: Vec; facing: number; width: number }[] {
  const { lines = 1, back = 0, bow = 0, of, wedge, files, ranks, gap } = d, man: Man = MEN[of[0]], { kind, spacing: [file, rank], worth = 1, armour, shield } = man, pitch = files * file + gap;
  if (d.units.reduce((n, u) => n + u.abreast, 0) !== d.abreast) throw new Error(`The units of ${d.group} are not ${d.abreast} companies wide`);
  const ahead = forward(d.facing), right = { x: ahead.y, y: -ahead.x };
  let first = 0;
  return d.units.map(({ id, name, abreast }) => {
    const places = Array.from({ length: abreast }, (_, k) => (first + k - (d.abreast - 1) / 2) * pitch), from = first;
    first += abreast;
    const mean = (of: number[]) => of.reduce((sum, v) => sum + v, 0) / of.length;
    const companies: Companies = {
      count: abreast * lines, files, ranks, spacing: [file / scale, rank / scale], gap: gap / scale, behind: lines > 1 ? (back - ranks * rank) / scale : 0,
      ...(of.length > 1 && { peoples: places.map((_, k) => of[(from + k) % of.length]) }),
    };
    // as many men to the rules as there is room for at their scale
    const unit: Unit = { id, side: d.side, name, kind, people: of[0], men: (companies.count * files * ranks * worth) / scale ** 2, quality: skill(man), ...(armour && { armour }), ...(shield && { shield }), group: d.group, ...(wedge && { wedge }), companies };
    const width = (abreast * pitch - gap) / scale, across = mean(places) / scale, front = mean(places.map((x) => bow * (1 - ((2 * x) / (pitch * d.abreast)) ** 2))) / scale - layout(unit, width).depth / 2;
    return { unit, at: { x: (d.at.x - corner.x) / scale + right.x * across + ahead.x * front, y: (d.at.y - corner.y) / scale + right.y * across + ahead.y * front }, facing: d.facing, width };
  });
}

/** Units side by side, by how many companies of the line each has. Several of one name are numbered from their left. */
export const cut = (id: string, name: string, ...abreast: number[]) => abreast.map((n, i) => ({ id: abreast.length > 1 ? `${id}-${i + 1}` : id, name, abreast: n }));

/** Makes divisions from version 1's numbers, where one of its metres is `scale` real ones: `x`, `y`, `gap` and `back` in its metres, `heading` in its degrees, clockwise from map up. */
export const byItsNumbers = (scale: number) => (side: Side, group: string, x: number, y: number, heading: number, { gap, back = 0, ...rest }: Omit<Division, "side" | "group" | "at" | "facing">): Division => ({
  side, group, at: v(x * scale, y * scale), facing: ((90 - heading) * Math.PI) / 180, gap: gap * scale, back: back * scale, ...rest,
});

/** Draws up both armies. `plan` leaves everyone where he stands, with whatever `order` changes for each unit, `at` being another place to start from. */
export function deploy(divisions: Division[], scale: number, corner: Vec) {
  const placed = divisions.flatMap((d) => drawUp(d, scale, corner)), units = placed.map((p) => p.unit);
  const plan = (side: Side, order: (id: string, here: Vec, group: string) => Partial<Order> & { at?: Vec }): Plan =>
    placed.filter(({ unit }) => unit.side === side).map(({ unit, at: here, facing, width }): Order => {
      const { at = here, ...rest } = order(unit.id, here, unit.group!);
      return { unit: unit.id, start: { at, facing, width }, path: [], ...rest };
    });
  /** Real men of a side. */
  const men = (side: Side) => units.reduce((n, { side: s, companies: c }) => n + (s === side ? c!.count * c!.files * c!.ranks : 0), 0);
  return { placed, units, plan, men };
}
