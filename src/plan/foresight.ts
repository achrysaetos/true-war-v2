import type { Cause, Recording, Scenario, Side, UnitState, Vec } from "../shared/types.ts";

/**
 * What a unit does by its order, or because the enemy comes to it. Whatever else it does, and
 * whatever it does once it has got where its arrow leads, belongs to the battle, not to its opening.
 */
const OPENING: ReadonlySet<Cause> = new Set(["hold", "path", "target", "meets", "faces", "strikes", "supports"]);

/** One unit's way until it first meets an enemy or acts for itself. `unit` is its index in the scenario, `arrives` when it stops, `foe` the enemy who ends its way. */
export type Move = { unit: number; id: string; side: Side; until: number; arrives: number; track: Vec[]; foe?: { id: string; shunned: boolean } };
/** Where two units meet, by their ids, or where one of them turns aside. */
export type Meeting = { at: Vec; seconds: number; units: string[]; shunned?: boolean };
/** What the player is shown before the battle: every opening move, but not how the fights end. */
export type Foresight = { moves: Move[]; meetings: Meeting[]; from: number; until: number };

/** When a unit no longer does what it was told, nor goes for an enemy on its way there, and what it does then. */
const leaving = ({ frames, step, happenings }: Recording, unit: number, from: number): { seconds: number; state?: UnitState } => {
  const arrives = happenings.find((h) => h.kind === "arrive" && h.unit === unit && h.time > from)?.time ?? Infinity;
  const at = frames.findIndex((frame, i) => {
    const { because } = frame[unit];
    return i * step > from && !(i * step > arrives ? because === "hold" || because === "path" : OPENING.has(because));
  });
  return at < 0 ? { seconds: Infinity } : { seconds: at * step, state: frames[at][unit] };
};

export const foresee = (recording: Recording, scenario: Scenario, from = 0): Foresight => {
  const left = scenario.units.map((_, unit) => leaving(recording, unit, from));
  const met = new Map<number, number>();
  const foes = new Map<number, Move["foe"]>();
  const meetings: Meeting[] = [];
  for (const h of recording.happenings) {
    if (h.time <= from || (h.kind !== "contact" && h.kind !== "flank" && h.kind !== "rear")) continue;
    const fresh = [h.unit, h.foe].filter((u) => u >= 0 && !met.has(u) && h.time <= left[u].seconds);
    for (const unit of fresh) {
      met.set(unit, h.time);
      const foe = scenario.units[unit === h.unit ? h.foe : h.unit];
      if (foe) foes.set(unit, { id: foe.id, shunned: false });
    }
    if (fresh.length) meetings.push({ at: h.at, seconds: h.time, units: [h.unit, h.foe].flatMap((u) => scenario.units[u]?.id ?? []) });
  }
  for (const [unit, { seconds, state }] of left.entries()) {
    if (!state || met.has(unit) || state.because === "over") continue;
    met.set(unit, seconds);
    foes.set(unit, state.because === "evades" && state.foe >= 0 ? { id: scenario.units[state.foe].id, shunned: true } : undefined);
  }
  const end = (recording.frames.length - 1) * recording.step;
  const start = Math.round(from / recording.step);
  const beaten = recording.frames[start].map(({ doing }) => doing === "rout" || doing === "gone");
  // It plays until half of those who meet anyone have done so, and half as long again if somebody is still on his arrow.
  const walks = scenario.units.map(({ side }, unit) => (side ? 0
    : recording.frames.findLastIndex((frame, i) => frame[unit].because === "path" && i * recording.step <= (met.get(unit) ?? end)) * recording.step));
  const times = [...met.values()].sort((a, b) => a - b);
  const half = times[times.length >> 1] ?? end;
  const last = Math.min(from + (half - from) * 1.5, Math.max(half, ...walks), recording.outcome.time - recording.step);
  const moves = scenario.units.flatMap(({ side, id }, unit) => {
    if (beaten[unit]) return [];
    const until = met.get(unit) ?? last;
    const track = recording.frames.slice(start, Math.floor(until / recording.step) + 1).map((frame) => frame[unit].at);
    const stops = track.findLastIndex((p, i) => i > 0 && Math.hypot(p.x - track[i - 1].x, p.y - track[i - 1].y) > 0.02);
    return [{ unit, id, side, until, arrives: from + Math.max(0, stops) * recording.step, track: thin(track), foe: foes.get(unit) }];
  });
  return { moves, meetings, from, until: last };
};

/** Points at least two metres apart: a unit that stands still leaves one. */
const thin = (track: Vec[]) => track.reduce<Vec[]>((kept, p) => {
  const before = kept.at(-1);
  if (!before || Math.hypot(p.x - before.x, p.y - before.y) >= 2) kept.push(p);
  return kept;
}, []);
