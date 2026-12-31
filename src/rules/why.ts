import type { Cause, Plan, Scenario, UnitState } from "../shared/types.ts";
import { givesWay } from "./body.ts";

/** Each order and reflex in one plain sentence. `foe` is the other unit's name, or "the enemy". `ordered` tells whose orders they are. */
const SAYS: Record<Exclude<Cause, "hold">, (foe: string, ordered: string) => string> = {
  path: () => "Following its arrow.",
  target: (foe, ordered) => `Going for ${foe}, ${ordered}.`,
  meets: (foe) => `Fighting ${foe}, who stood in its way.`,
  faces: (foe) => `Facing ${foe}, who struck it from the side or behind.`,
  strikes: (foe) => `Striking ${foe}, who came within reach of its place.`,
  returns: () => "Going back to its place.",
  next: (foe) => `It has done what it was ordered, so it goes for the nearest enemy, ${foe}.`,
  chases: (foe) => `Riding down ${foe}, whom it has just broken. Then it goes back to its orders.`,
  supports: (foe) => `Backing up the friends in front, who are fighting ${foe}.`,
  gives: (foe, ordered) => `Giving ground slowly before ${foe}, ${ordered}.`,
  evades: (foe) => `Keeping its distance from ${foe}.`,
  cornered: (foe) => `It can get no farther away from ${foe}, so it turns to him.`,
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

/** So many metres from where its order ended, a unit is no longer in its place. */
const STRAYED = 30;

/** What a unit is doing and why, in a sentence or two, for every screen that has to say it. `plan` is the plan of its own side. */
export function why(scenario: Scenario, plan: Plan, i: number, state: UnitState): string {
  const { id, side, kind, column } = scenario.units[i];
  const ordered = side === 0 ? "as you ordered" : "as ordered";
  const foe = scenario.units[state.foe]?.name ?? "the enemy";
  if (state.because === "hold") {
    if (state.doing === "shoot") return `Shooting at ${foe} from its place.`;
    const order = plan.find((o) => o.unit === id);
    if (order && state.passed < order.path.length) {
      const { at, facing } = order.start;
      return givesWay(order, { ...at, fx: Math.cos(facing), fy: Math.sin(facing) }) ? `Waiting for the enemy. Then it gives ground slowly, ${ordered}.` : "About to follow its arrow.";
    }
    if (order?.target && !order.path.length && Math.hypot(state.at.x - order.start.at.x, state.at.y - order.start.at.y) < 1) return `About to go for ${scenario.units.find((u) => u.id === order.target)?.name ?? "the enemy"}, ${ordered}.`;
    const [end = order?.start.at] = order?.path.slice(-1) ?? [];
    const waits = end && Math.hypot(state.at.x - end.x, state.at.y - end.y) > STRAYED
      ? kind === "skirmisher" ? "Keeping away from the enemy has brought it here, where it waits" : column ? "It met the enemy on the march, so it stays here in line" : "It has done what it was ordered, and waits here"
      : order?.target ? "It has done what it was ordered, and waits here"
      : order?.path.length ? "It has come to the end of its arrow and waits there"
      : side === 0 ? "You drew no arrow for it, so it holds its place" : "Holding its place, as ordered";
    return `${waits}${state.foe >= 0 ? `, ready for ${foe}` : ""}.`;
  }
  if (state.because === "over" && state.doing === "pursue") return `The battle is won, and it goes after ${foe}.`;
  if (state.because === "gives" && state.doing === "stand") return `Waiting for the enemy. Then it gives ground slowly, ${ordered}.`;
  if (state.because === "faces" && state.doing === "march") return `Turning to meet ${foe}, who is coming at it.`;
  if (state.because === "path" && state.doing === "shoot") return `Stopped on its way to shoot at ${foe}.`;
  if (state.because === "path" && state.foe >= 0) return `Following its arrow, and shooting at ${foe} on the way.`;
  if (state.because === "path" && state.doing === "gone") return "It marched off the field, as ordered.";
  const held = state.doing === "fight" && state.because !== "faces";
  if (held && state.hit === "flank") return `Fighting ${foe}, and pinned: it cannot turn to the enemy on its flank.`;
  if (held && state.hit === "rear") return `Fighting ${foe}, and pinned: it cannot turn to the enemy behind it.`;
  return SAYS[state.because](foe, ordered);
}
