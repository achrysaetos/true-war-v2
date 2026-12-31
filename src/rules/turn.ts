import type { Order } from "../shared/types.ts";
import type { Battle } from "./battle.ts";
import { givesWay } from "./body.ts";
import { cos, sin } from "./trig.ts";

/** Gives units new orders in the middle of the battle. Whoever has broken or left no longer hears them. */
export function turnTo(war: Battle, orders: Order[]) {
  for (const order of orders) {
    const b = war.bodies.find((b) => b.unit.id === order.unit);
    if (!b) throw new Error(`No unit ${order.unit}`);
    if (b.fled >= 0 || b.doing === "gone") continue;
    const { path, end, target } = order;
    const [fx, fy] = end && !path.length ? [cos(end.facing), sin(end.facing)] : [b.fx, b.fy];
    const quarry = target ? war.scenario.units.findIndex((u) => u.id === target) : -1;
    Object.assign(b, {
      order, route: path, next: 0, level: null, stuck: 0, via: null, looks: 0,
      // It is under way already, so an arrow backwards means now. Only from a fight does it go step by step.
      gives: b.held && givesWay(order, b), struck: true,
      forms: !!end && !path.length,
      post: { x: b.x, y: b.y, fx, fy },
      because: "hold", prey: quarry, quarry, hunts: false, nears: false, rounds: false, thinks: 0, mate: -1, stays: 0, chased: -1,
    });
  }
}
