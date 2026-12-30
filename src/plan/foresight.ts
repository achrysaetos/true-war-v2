import type { Recording, Scenario, Side, Vec } from "../shared/types.ts";

/** One unit's way up to its first meeting with an enemy. `unit` is its index in the scenario, `arrives` when it stops. */
type Move = { unit: number; id: string; side: Side; until: number; arrives: number; track: Vec[] };
type Meeting = { at: Vec; seconds: number };
/** What the player is shown before the battle: every opening move, but not how the fights end. */
export type Foresight = { moves: Move[]; meetings: Meeting[]; from: number; until: number };

export const foresee = (recording: Recording, scenario: Scenario, from = 0): Foresight => {
  const met = new Map<number, number>();
  const meetings: Meeting[] = [];
  for (const h of recording.happenings) {
    if (h.time <= from || (h.kind !== "contact" && h.kind !== "flank" && h.kind !== "rear" && h.kind !== "break")) continue;
    const fresh = (h.kind === "break" ? [h.unit] : [h.unit, h.foe]).filter((u) => u >= 0 && !met.has(u));
    for (const unit of fresh) met.set(unit, h.time);
    if (fresh.length && h.kind !== "break") meetings.push({ at: h.at, seconds: h.time });
  }
  const end = (recording.frames.length - 1) * recording.step;
  const last = met.size ? Math.max(...met.values()) : end;
  const beaten = recording.frames[Math.round(from / recording.step)].map(({ doing }) => doing === "rout" || doing === "gone");
  const moves = scenario.units.flatMap(({ side, id }, unit) => {
    if (beaten[unit]) return [];
    const until = met.get(unit) ?? last;
    const track = recording.frames.slice(Math.round(from / recording.step), Math.floor(until / recording.step) + 1).map((frame) => frame[unit].at);
    const stops = track.findLastIndex((p, i) => i > 0 && Math.hypot(p.x - track[i - 1].x, p.y - track[i - 1].y) > 0.02);
    return [{ unit, id, side, until, arrives: from + Math.max(0, stops) * recording.step, track: thin(track) }];
  });
  return { moves, meetings, from, until: last };
};

/** Points at least two metres apart: a unit that stands still leaves one. */
const thin = (track: Vec[]) => track.reduce<Vec[]>((kept, p) => {
  const before = kept.at(-1);
  if (!before || Math.hypot(p.x - before.x, p.y - before.y) >= 2) kept.push(p);
  return kept;
}, []);
