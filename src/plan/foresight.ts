import type { Cause, Recording, Scenario, Side, Vec } from "../shared/types.ts";

/** What a unit does by its order, or because the enemy comes to it. Whatever else it does belongs to the battle, not to its opening. */
const OPENING: ReadonlySet<Cause> = new Set(["hold", "path", "target", "meets", "faces", "strikes", "supports"]);

/** One unit's way until it first meets an enemy or acts for itself. `unit` is its index in the scenario, `arrives` when it stops, `foe` the enemy who ends its way. */
export type Move = { unit: number; id: string; side: Side; until: number; arrives: number; track: Vec[]; foe?: { id: string; shunned: boolean } };
type Meeting = { at: Vec; seconds: number };
/** What the player is shown before the battle: every opening move, but not how the fights end. */
export type Foresight = { moves: Move[]; meetings: Meeting[]; until: number };

export const foresee = (recording: Recording, scenario: Scenario): Foresight => {
  const met = new Map<number, number>();
  const foes = new Map<number, Move["foe"]>();
  const meetings: Meeting[] = [];
  for (const h of recording.happenings) {
    if (h.kind !== "contact" && h.kind !== "flank" && h.kind !== "rear") continue;
    const fresh = [h.unit, h.foe].filter((u) => u >= 0 && !met.has(u));
    for (const unit of fresh) {
      met.set(unit, h.time);
      const foe = scenario.units[unit === h.unit ? h.foe : h.unit];
      if (foe) foes.set(unit, { id: foe.id, shunned: false });
    }
    if (fresh.length) meetings.push({ at: h.at, seconds: h.time });
  }
  scenario.units.forEach((_, unit) => {
    const leaves = recording.frames.findIndex((frame) => !OPENING.has(frame[unit].because)) * recording.step;
    if (leaves < 0 || leaves >= (met.get(unit) ?? Infinity)) return;
    const { because, foe } = recording.frames[Math.round(leaves / recording.step)][unit];
    if (because === "over") return;
    met.set(unit, leaves);
    foes.set(unit, because === "evades" && foe >= 0 ? { id: scenario.units[foe].id, shunned: true } : undefined);
  });
  const end = (recording.frames.length - 1) * recording.step;
  // It plays until half of those who meet anyone have done so, and half as long again if somebody is still on his arrow.
  const walks = scenario.units.map(({ side }, unit) => (side ? 0
    : recording.frames.findLastIndex((frame, i) => frame[unit].because === "path" && i * recording.step <= (met.get(unit) ?? end)) * recording.step));
  const times = [...met.values()].sort((a, b) => a - b);
  const half = times[times.length >> 1] ?? end;
  const last = Math.min(half * 1.5, Math.max(half, ...walks));
  const moves = scenario.units.map(({ side, id }, unit) => {
    const until = met.get(unit) ?? last;
    const track = recording.frames.slice(0, Math.floor(until / recording.step) + 1).map((frame) => frame[unit].at);
    const stops = track.findLastIndex((p, i) => i > 0 && Math.hypot(p.x - track[i - 1].x, p.y - track[i - 1].y) > 0.02);
    return { unit, id, side, until, arrives: Math.max(0, stops) * recording.step, track: thin(track), foe: foes.get(unit) };
  });
  return { moves, meetings, until: last };
};

/** Points at least two metres apart: a unit that stands still leaves one. */
const thin = (track: Vec[]) => track.reduce<Vec[]>((kept, p) => {
  const before = kept.at(-1);
  if (!before || Math.hypot(p.x - before.x, p.y - before.y) >= 2) kept.push(p);
  return kept;
}, []);
