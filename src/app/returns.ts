import { type Return, returns } from "../battles/returns.ts";
import { challenge } from "../friends/desk.ts";
import { plain } from "../friends/plans.ts";
import { TODAY } from "../friends/post.ts";
import { simulate } from "../rules/simulate.ts";
import { addressOf, led } from "../shared/led.ts";
import { clock } from "../shared/moment.ts";
import type { Plan, Scenario, Side } from "../shared/types.ts";
import type { Match } from "./battle.ts";
import { keepOf, nextOf } from "./next.ts";
import { known, type Win, winAt } from "./won.ts";

/** One plan of the general whom the player fights here. */
interface Foe {
  /** Null for the plan he has at first. */
  again: Return | null;
  /** #cannae is his first plan and #cannae/2 the next, so that each keeps its own tries and wins. */
  address: string;
  keep: string;
  scenario: Scenario;
}

/** What the story of the first battle says of the evening, which counts whatever the enemy does. */
const task = ({ goal }: Scenario) => (goal ? `${goal.holds === 0 ? "Hold out until" : "Beat him before"} evening, ${clock(goal.until)} from now.` : "");

/** Every plan he has, the first one first. */
export function foesOf(battle: Scenario, side: Side): Foe[] {
  const first = led(battle, side), [own, foe] = first.armies;
  const again = (returns[addressOf(battle, side)] ?? []).map((again, i): Foe => ({
    again,
    address: `${addressOf(battle, side)}/${i + 2}`,
    keep: `${keepOf(battle, side)}-${i + 2}`,
    scenario: { ...first, armies: [{ ...own, story: [`${foe.general} is back with another plan.`, again.says, task(first)].filter(Boolean).join(" ") }, { ...foe, plan: plain(again.plan, battle, (1 - side) as Side) }] },
  }));
  return [{ again: null, address: addressOf(battle, side), keep: keepOf(battle, side), scenario: first }, ...again];
}

/**
 * The plan with which he comes back after a defeat. No chance is in it: he takes the first of those the player has not beaten yet
 * that beats the plan which has just beaten him. Undefined once all are beaten.
 */
export function answerTo(foes: Foe[], plan: Plan, won: (name: string) => Win | undefined = winAt): { foe: Foe; beats: boolean } | undefined {
  const left = foes.filter(({ again, keep }) => again && !won(keep));
  const foe = left.find(({ scenario }) => simulate(scenario, [plan, scenario.armies[1].plan]).outcome.winner === 1);
  return foe ? { foe, beats: true } : left.length ? { foe: left[0], beats: false } : undefined;
}

/** The plan he came back for, on its way from the ending to the screen where it lies drawn. */
let brought: { to: string; plan: Plan } | undefined;

/** One side of a battle, against the first plan of its enemy or the one that an address asks for. */
export function battleAt(battle: Scenario, side: Side, number: number): Match {
  const foes = foesOf(battle, side), now = foes[number - 1] ?? foes[0], { general } = now.scenario.armies[1];
  const start = brought?.to === now.address ? brought.plan : undefined;
  brought = undefined;
  const go = (address: string) => () => void (location.hash = address);
  const back = foes.filter((foe) => foe !== now && (!foe.again || known(foe.keep)));
  return {
    scenario: now.scenario,
    keep: now.keep,
    news: !!now.again,
    ...(start && { start: { plan: start, says: "The arrows are the plan you beat him with." } }),
    back: back.map(({ again, address }) => ({ label: again ? `${general}: ${again.name}` : `${general}'s first plan`, go: go(address) })),
    next(plan, turned) {
      const answer = answerTo(foes, plan), then = nextOf(battle, side);
      return [
        ...(answer ? [{
          label: `${general} returns`,
          why: answer.beats && !turned ? "He has a new plan, and it beats the one you just used." : "He has a new plan. Can you beat that one too?",
          main: true,
          go: () => {
            brought = { to: answer.foe.address, plan };
            location.hash = answer.foe.address;
          },
        }] : []),
        ...(then ? [{ ...then, main: true, go: go(then.address) }] : []),
      ];
    },
    onward: challenge(TODAY, battle, side, undefined, now.again ? now.scenario.armies[1].plan : undefined),
  };
}
