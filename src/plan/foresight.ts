import type { Recording, Scenario, Side, Vec } from "../shared/types.ts";

/** One unit's way up to its first meeting with an enemy. `unit` is its index in the scenario, `arrives` when it stops. */
type Move = { unit: number; side: Side; until: number; arrives: number; track: Vec[] };
type Meeting = { at: Vec; seconds: number };
/** What the player is shown before the battle: every opening move, but not how the fights end. */
export type Foresight = { moves: Move[]; meetings: Meeting[]; until: number };

const APART = 25;

export const foresee = (recording: Recording, scenario: Scenario): Foresight => {
  const met = new Map<number, number>();
  const meetings: Meeting[] = [];
  for (const h of recording.happenings) {
    if (h.kind !== "contact") continue;
    const fresh = [h.unit, h.foe].filter((u) => u >= 0 && !met.has(u));
    for (const unit of fresh) met.set(unit, h.time);
    if (fresh.length && !meetings.some((m) => Math.hypot(m.at.x - h.at.x, m.at.y - h.at.y) < APART))
      meetings.push({ at: h.at, seconds: h.time });
  }
  const end = (recording.frames.length - 1) * recording.step;
  const last = met.size ? Math.max(...met.values()) : end;
  const moves = scenario.units.map(({ side }, unit) => {
    const until = met.get(unit) ?? last;
    const track = recording.frames.slice(0, Math.floor(until / recording.step) + 1).map((frame) => frame[unit].at);
    const stops = track.findLastIndex((p, i) => i > 0 && Math.hypot(p.x - track[i - 1].x, p.y - track[i - 1].y) > 0.02);
    return { unit, side, until, arrives: Math.max(0, stops) * recording.step, track: thin(track) };
  });
  return { moves, meetings, until: last };
};

/** Points at least two metres apart: a unit that stands still leaves one. */
const thin = (track: Vec[]) => track.reduce<Vec[]>((kept, p) => {
  const before = kept.at(-1);
  if (!before || Math.hypot(p.x - before.x, p.y - before.y) >= 2) kept.push(p);
  return kept;
}, []);
