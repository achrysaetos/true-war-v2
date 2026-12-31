import type { LandName } from "../ground/lands.ts";

/**
 * What the parts of the game say to each other. Positions are metres on the field, x to the right and y up the map,
 * from its lower left corner. Angles are radians, 0 to the right and growing anticlockwise. Time is seconds as watched.
 */
export interface Vec {
  x: number;
  y: number;
}

/** 0 is the player. */
export type Side = 0 | 1;

/** What the rules know a unit by. Who its men are is `people`, which only changes how they look. */
export type Kind = "heavy" | "light" | "spears" | "skirmisher" | "cavalry" | "lightCavalry" | "horseArcher" | "lancer" | "camels"
  | "bowmen" | "pikes" | "chariots" | "elephants" | "engines" | "baggage";

/** What its men wear: hardly anything, a little such as linen or a small plate, a coat of mail or bronze, or man and horse in iron. */
export type Armour = "none" | "light" | "good" | "full";
export type Shield = "none" | "small" | "large";

export interface Unit {
  id: string;
  side: Side;
  name: string;
  kind: Kind;
  people: string;
  /** Its strength in the rules, which need not be whole. The field shows more: see `heads`. */
  men: number;
  /** The skill of its men: they strike harder and hold longer. 1 when left out. */
  quality?: number;
  /** What is usual for its kind when left out. */
  armour?: Armour;
  shield?: Shield;
  /** The share of its staying power it starts with, as when its men are hungry or frozen. 1 when left out. */
  fresh?: number;
  /** Horse drawn up in a wedge: all of it strikes at the point, not only the first rank. */
  /** It lies hidden, keeps still, and follows its order once the first unit of its side fights or the enemy finds one of them. */
  ambush?: boolean;
  /** On the march, one part behind the other. It becomes a line where it stands once an enemy is near, and marches no farther. */
  column?: boolean;
  wedge?: boolean;
  /** The wing or line it belongs to, a key of `Scenario.groups`. Taking hold of one unit takes hold of its whole group. */
  group?: string;
  /** How its men are ranked. Left out, they stand in one solid block. */
  companies?: Companies;
}

/**
 * The bodies a unit is drawn up in, such as maniples: how many, and the files and ranks of each. Lengths are metres of the
 * field, like all others. The rules know the unit's outline and nothing about its companies.
 */
export interface Companies {
  count: number;
  files: number;
  ranks: number;
  /** From man to man along the front, and from rank to rank. */
  spacing: [file: number, rank: number];
  /** Open ground between two companies side by side, and between one line of them and the next. */
  gap: number;
  behind: number;
  /** Who stands in the first company, the second and so on, over and over. Left out, all are the unit's `people`. */
  peoples?: string[];
}

/** A formation: the middle of its body, the way it faces, and how wide its front is. Its depth follows from its men. */
export interface Formation {
  at: Vec;
  facing: number;
  width: number;
}

export interface Order {
  unit: string;
  start: Formation;
  /** Points to pass after the start, already smoothed. Empty means it holds its ground. */
  path: Vec[];
  /** The formation taken up where the path ends. Left out, it keeps its width and faces the way it arrived. */
  end?: { facing: number; width: number };
  /** Set once the player has taken it out of its group. Only the planning screen reads it. */
  group?: string;
  /** The enemy unit the path was drawn onto. It goes for that unit wherever it has got to. */
  target?: string;
}

/** One order for every unit of a side, in the order the player drew them. */
export type Plan = Order[];

/** New orders in the middle of a battle that was fought before, for the units named. They are carried out at once, and everyone else goes on as he was. */
export interface Turn {
  time: number;
  /** Each starts from where its unit stands at that time, and how wide. */
  orders: Order[];
}

export interface Area {
  /** Nobody crosses a river, the sea, a cliff or a wall. A ford and the steep bank of a stream slow. Foot climbs a rampart, horse does not. Woods hide. A wall or a rampart shelters those who hold it, and is at most 3 m thick. */
  kind: "river" | "hill" | "woods" | "marsh" | "cliff" | "sea" | "wall" | "ford" | "bank" | "rampart";
  outline: Vec[];
}

export interface Ground {
  width: number;
  height: number;
  /** The country round the middle of the field, one of `src/ground/lands`. Its heights are there too. */
  land?: LandName;
  /** Where on that land the middle of the field lies, in real metres. Left out, it is the land's own middle. */
  middle?: Vec;
  areas: Area[];
  /** Nobody sees an enemy farther off than this many metres before the two have met. */
  fog?: { sight: number };
}

export interface Scenario {
  id: string;
  title: string;
  date: string;
  /** Real metres to a metre of the field, and real seconds to a second as watched from above. The rules never read it. */
  scale: number;
  ground: Ground;
  armies: [Army, Army];
  units: Unit[];
  goal?: Goal;
  /** What differs when the player leads the other army, see `led`. Without it the same goal and the same enemy plan would make no puzzle. */
  other?: { goal?: Goal; plan?: Plan };
  /** The wings and lines that units belong to, by `Unit.group`. */
  groups?: Record<string, Group>;
}

/** One side only has to hold out until this second. The other wins by breaking it, or with `past` once a unit has marched off behind it. */
export interface Goal {
  holds: Side;
  until: number;
  past?: true;
  /** Whoever holds fights to the last, even when his general has fallen. */
  last?: true;
}

export interface Group {
  name: string;
  /** Who leads it, and the unit he rides with. */
  leader?: { name: string; with: string };
  /** Where it may set up, when that is not where the rest of its army may. */
  zone?: Zone;
}

/** A part of the field, by two of its corners. */
export interface Zone {
  min: Vec;
  max: Vec;
}

export interface Army {
  name: string;
  general: string;
  /** What whoever leads it reads before planning, in a few sentences. */
  story: string;
  /** Real men on the field, each of them drawn. Units without `companies` share them out by their `men`. */
  strength: number;
  /** Where this side may set up. */
  zone: Zone;
  /** What history did. The enemy fights by it, and the player starts from it. */
  plan: Plan;
}

/** How many real men one man of the rules stands for. */
export const stands = ({ armies, units }: Scenario, side: Side) => armies[side].strength / units.reduce((n, u) => n + (u.side === side ? u.men : 0), 0);

/** Where a unit may set up. */
export const zoneOf = ({ armies, groups }: Scenario, { side, group }: Unit): Zone => (group && groups?.[group]?.zone) || armies[side].zone;

/** The real men of a unit. */
export const heads = (scenario: Scenario, unit: Unit) => (unit.companies ? unit.companies.count * unit.companies.files * unit.companies.ranks : Math.round(unit.men * stands(scenario, unit.side)));

/** "support" stands close behind a friend's fight, "fallBack" gives ground in order, "pursue" goes after a beaten enemy. */
export type Doing = "stand" | "march" | "charge" | "fight" | "support" | "shoot" | "fallBack" | "pursue" | "rout" | "gone";

/** Why a unit does what it does: its order, or one of the fixed reflexes. `why` in `src/rules` says each in a sentence. */
export type Cause =
  | "hold" | "path" | "lurks" | "forms" | "halts" | "target"
  | "meets" | "faces" | "strikes" | "returns" | "next" | "supports" | "gives" | "evades" | "cornered" | "chases" | "spent" | "done" | "shies" | "refills" | "horn" | "broken" | "over";

/** A unit at one moment. */
export interface UnitState extends Formation {
  depth: number;
  men: number;
  /** 1 is fresh, and at 0 the unit breaks. */
  morale: number;
  doing: Doing;
  because: Cause;
  /** Index in `scenario.units` of the enemy it is dealing with, or -1. */
  foe: number;
  /** Its close order is lost on rough ground, so its front protects it no better than anyone's. */
  ragged?: boolean;
  /** No enemy can see it. */
  hidden?: boolean;
  /** The worst side it is being hit on right now. */
  hit: "front" | "flank" | "rear" | null;
  /** How many points of its path lie behind it. */
  passed: number;
}

/** Something worth showing or explaining. `unit` and `foe` are indexes in `scenario.units`. */
export interface Happening {
  time: number;
  kind: "contact" | "charge" | "flank" | "rear" | "volley" | "reflex" | "waver" | "break" | "destroyed" | "general" | "arrive";
  unit: number;
  /** The other unit in it, or -1. */
  foe: number;
  at: Vec;
  /** For a reflex, which one, in words a player reads: "turns to face". */
  what?: string;
}

export interface Outcome {
  winner: Side | null;
  time: number;
  /** Why it ended, in a sentence a player reads. */
  why: string;
  /** Men lost by each side. */
  lost: [number, number];
}

/** Everything that happened. The screens read it and never ask the rules anything else. */
export interface Recording {
  /** Seconds between two frames. */
  step: number;
  /** One state per unit, in the order of `scenario.units`. */
  frames: UnitState[][];
  happenings: Happening[];
  outcome: Outcome;
}

/** The seam between the rules and everything else. It is pure: the same plans and turns always give the same recording, and up to a turn it is the one without it. */
export type Simulate = (scenario: Scenario, plans: [Plan, Plan], turns?: Turn[]) => Recording;

/** A part of the page, in pixels from its upper left corner. */
export interface Part { left: number; top: number; right: number; bottom: number }

/** The picture of the battlefield. The planning screen draws over it, so both always agree on where things are. */
export interface FieldView {
  /** Why each unit is a block and not its men: this browser can't draw them, or it stopped while it did. */
  readonly flat?: "cannot" | "stopped";
  /** Shows a moment of a recording. Called for every picture, and again for the same moment while paused. `times` says how many times faster than `pace` the battle runs. */
  show(recording: Recording, time: number, times?: number): void;
  /** Waits until the last picture is really on the page. The first one takes longest, and may be covered until then. */
  shown?(): Promise<unknown>;
  /** "plan" looks straight down on the whole field. "watch" may fly where it likes. */
  look(how: "plan" | "watch"): void;
  /** While planning, draws everyone clear of words that fill the page from its upper left corner to this place, and on a phone as large as fits, until the next `look`. `men` are places in metres from the middle of the field. */
  clearOf(words: Vec, men: Vec[]): void;
  /** While looking straight down, draws these places of the ground as large as fits into this part of the page, until the next `look`. */
  frame(places: Vec[], part: Part): void;
  /** Between the ground and pixels from the upper left corner of the element. */
  toScreen(p: Vec): Vec;
  toGround(p: Vec): Vec;
  /** The unit whose men stand nearest to a place of the page in the last picture, or -1 when none stand near it. */
  unitAt(p: Vec): number;
  /** While planning, draws the map this many times larger or smaller, never smaller than the whole field, and moves what was at one place of the page to another, or keeps it there. `look` starts from the whole field again. */
  zoom(at: Vec, factor: number, to?: Vec): void;
  /** How fast the battle should run for the view as it is now: 1 from above, and as slow as life among the men. */
  pace(): number;
  /** Sound may start only after a click. */
  sound(on: boolean): void;
  dispose(): void;
}
export type CreateField = (host: HTMLElement, scenario: Scenario) => Promise<FieldView>;

/** The planning screen: marks and drags over the field. */
export interface Planner {
  /** What would happen under the plan as it is now. */
  preview(recording: Recording): void;
  /** Keeps both armies and their names clear of words that fill the page from its upper left corner to this place. */
  clearOf(words: Vec): void;
  /** The words are gone but for those down to this place, so names may stand there. Nothing else moves. */
  uncover(words: Vec): void;
  dispose(): void;
}
export type CreatePlanner = (
  host: HTMLElement,
  field: FieldView,
  scenario: Scenario,
  plan: Plan,
  /** Called with a new plan at every step of a drag. The old one is left as it was. */
  change: (plan: Plan) => void,
  /** In the middle of a battle: when, and how everyone stands. Both plans in the scenario then start from there. */
  midway?: { time: number; states: UnitState[] },
  /** Side 0 is the army the player will fight, and he only sets it up. */
  foreign?: true,
  /** The enemy's plan is news, so his arrows are drawn as well and not only when somebody points at him. */
  news?: boolean,
) => Planner;
