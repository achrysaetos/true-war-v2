import type { Cause, Scenario, UnitState } from "../shared/types.ts";

/** Each order and reflex in one plain sentence. `foe` is the other unit's name, or "the enemy". */
const SAYS: Record<Cause, (foe: string) => string> = {
  hold: () => "Holding its place, as you ordered.",
  path: () => "Following its arrow.",
  target: (foe) => `Going for ${foe}, as you ordered.`,
  meets: (foe) => `Fighting ${foe}, who stood in its way.`,
  faces: (foe) => `Facing ${foe}, who struck it from the side or behind.`,
  strikes: (foe) => `Striking ${foe}, who came within reach of its place.`,
  returns: () => "Going back to its place.",
  next: (foe) => `It has done what you ordered, so it goes for the nearest enemy, ${foe}.`,
  supports: (foe) => `Backing up the friends in front, who are fighting ${foe}.`,
  gives: (foe) => `Giving ground slowly before ${foe}, as you ordered.`,
  evades: (foe) => `Keeping its distance from ${foe}.`,
  refills: () => "Out of arrows, so it rides to the camels for more.",
  forms: (foe) => `${foe} came near, so the column became a line where it stood.`,
  halts: () => "The column has halted, because a part of it is fighting.",
  lurks: () => "It lies hidden until the first of its side fights.",
  shies: (foe) => `Its horses will not go near ${foe}.`,
  done: () => "It has made its one charge, and goes home.",
  spent: () => "Out of missiles, so it goes home.",
  horn: (foe) => `Nobody was fighting, so the horn sent everyone forward. It goes for ${foe}.`,
  broken: () => "Broken. It runs and will not come back.",
  over: () => "The battle is decided.",
};

/** What a unit is doing and why, in a sentence or two, for every screen that has to say it. */
export function why(scenario: Scenario, state: UnitState): string {
  const foe = scenario.units[state.foe]?.name ?? "the enemy";
  if (state.because === "hold" && state.foe >= 0) {
    return state.doing === "shoot" ? `Shooting at ${foe} from its place.` : `Holding its place, ready for ${foe}.`;
  }
  if (state.because === "faces" && state.doing === "march") return `Turning to meet ${foe}, who is coming at it.`;
  if (state.because === "path" && state.doing === "shoot") return `Stopped on its way to shoot at ${foe}.`;
  if (state.because === "path" && state.foe >= 0) return `Following its arrow, and shooting at ${foe} on the way.`;
  if (state.because === "path" && state.doing === "gone") return "It marched off the field, as ordered.";
  const held = state.doing === "fight" && state.because !== "faces";
  if (held && state.hit === "flank") return `Fighting ${foe}, and pinned: it cannot turn to the enemy on its flank.`;
  if (held && state.hit === "rear") return `Fighting ${foe}, and pinned: it cannot turn to the enemy behind it.`;
  return SAYS[state.because](foe);
}
