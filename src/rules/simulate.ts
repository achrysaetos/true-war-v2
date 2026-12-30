import type { Simulate, UnitState } from "../shared/types.ts";
import { Battle, TICK } from "./battle.ts";
import { decide } from "./choose.ts";
import { HIT, measure, touch } from "./contact.ts";
import { RULES } from "./kinds.ts";
import { push } from "./push.ts";
import { hurt, settle } from "./rout.ts";
import { turnTo } from "./turn.ts";
import { watch } from "./sight.ts";
import { atan2 } from "./trig.ts";
import { march } from "./walk.ts";

const TICKS_A_FRAME = 2;

/**
 * Fights the battle. Each tick has six steps, and each step reads what the one before left for every unit, so neither
 * side ever moves first: who touches whom, what each unit does about it, moving, making room, harm, and breaking.
 */
export const simulate: Simulate = (scenario, plans, turns = []) => {
  const war = new Battle(scenario, plans);
  const frames = [frame(war)];
  for (let tick = 1; war.over < 0 || war.time < war.over + RULES.after; tick++) {
    // A turn at a frame's time finds everyone as that frame shows them.
    for (const { time, orders } of turns) if (Math.round(time / TICK) === tick - 1) turnTo(war, orders);
    war.time = tick * TICK;
    measure(war);
    touch(war);
    watch(war);
    decide(war);
    march(war);
    push(war);
    hurt(war);
    settle(war);
    if (tick % TICKS_A_FRAME === 0) frames.push(frame(war));
  }
  const lost: [number, number] = [0, 0];
  for (const b of war.bodies) lost[b.unit.side] += b.unit.men - b.men;
  return {
    step: TICK * TICKS_A_FRAME,
    frames,
    happenings: war.happenings,
    outcome: { winner: war.winner, time: war.over, why: war.ending, lost: [Math.round(lost[0]), Math.round(lost[1])] },
  };
};

/** What every screen reads. A unit in which nothing changed keeps the state it had. */
function frame(war: Battle): UnitState[] {
  war.last = war.bodies.map((b, i) => {
    const was = war.last[i];
    const hit = b.strike > 0 && b.fled < 0 ? HIT[b.hit] : null;
    const morale = b.health / b.fresh;
    const ragged = b.kind.guard < 1 && !b.kind.beast && b.ragged > war.time;
    const same = was && was.at.x === b.x && was.at.y === b.y && was.men === b.men && was.morale === morale && was.doing === b.doing && was.because === b.because && was.foe === b.foe && was.hit === hit && !was.ragged === !ragged && !was.hidden === !b.hidden && was.passed === b.next && was.width === b.halfWidth * 2;
    const facing = atan2(b.fy, b.fx);
    if (same && was.facing === facing) return was;
    return {
      at: { x: b.x, y: b.y }, facing, width: b.halfWidth * 2, depth: b.halfDepth * 2,
      men: b.men, morale, doing: b.doing, because: b.because, foe: b.foe, hit, passed: b.next, ...(ragged && { ragged }), ...(b.hidden && { hidden: true }),
    };
  });
  return war.last;
}
