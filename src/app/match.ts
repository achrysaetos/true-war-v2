import { challenge } from "../friends/desk.ts";
import { TODAY } from "../friends/post.ts";
import type { Plan, Scenario, Side } from "../shared/types.ts";
import type { Match } from "./battle.ts";
import { beaters } from "./beaters.ts";
import { nextOf } from "./next.ts";
import { answerTo, foesOf } from "./returns.ts";
import { comeBack, hasReturned } from "./won.ts";

/** The plan he came back for, on its way from the ending to the screen where it lies drawn. */
let brought: { to: string; plan: Plan } | undefined;

/** `beaters` worked out beside the page, or on it where no worker starts. */
const tried = (scenarios: Scenario[], plan: Plan) => new Promise<boolean[]>((answer) => {
  const beside = new Worker(new URL("./returns.worker.ts", import.meta.url), { type: "module" });
  const told = (beats: boolean[]) => (beside.terminate(), answer(beats));
  beside.onmessage = ({ data }: MessageEvent<boolean[]>) => told(data);
  beside.onerror = () => told(beaters(scenarios, plan));
  beside.postMessage({ scenarios, plan });
});

/** One side of a battle, against the first plan of its enemy or the one that an address asks for. */
export function battleAt(battle: Scenario, side: Side, number: number): Match {
  const foes = foesOf(battle, side), now = foes[number - 1] ?? foes[0], { general } = now.scenario.armies[1];
  const start = brought?.to === now.address ? brought.plan : undefined;
  brought = undefined;
  const go = (address: string) => () => void (location.hash = address);
  const back = foes.filter((foe) => foe !== now && (!foe.again || hasReturned(foe.keep)));
  /** What came of each plan that has won here, so that a second look at its battle waits for nothing. */
  const known = new Map<string, Promise<boolean[]>>();
  const beatersOf = (plan: Plan) => {
    const key = JSON.stringify(plan);
    if (!known.has(key)) known.set(key, foes.length > 1 ? tried(foes.map((foe) => foe.scenario), plan) : Promise.resolve([]));
    return known.get(key)!;
  };
  return {
    scenario: now.scenario,
    keep: now.keep,
    news: !!now.again,
    ...(start && { start: { plan: start, says: "The arrows are the plan you beat him with." } }),
    back: back.map(({ again, address }) => ({ label: again ? `${general}: ${again.name}` : `${general}'s first plan`, go: go(address) })),
    async next(plan, turned) {
      const beats = await beatersOf(plan);
      return () => {
        const answer = answerTo(foes, beats), then = nextOf(battle, side);
        if (answer) comeBack(answer.foe.keep);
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
          ...(then ? [{ ...then, ...(!answer && now.again && { why: `You have beaten every plan ${general} has. ${then.why}` }), main: true, go: go(then.address) }] : []),
        ];
      };
    },
    onward: challenge(TODAY, battle, side, undefined, now.again ? now.scenario.armies[1].plan : undefined),
  };
}
