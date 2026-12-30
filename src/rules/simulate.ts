import { forward, ranks } from "../shared/formation.ts";
import type { Happening, Kind, Side, Simulate, UnitState, Vec } from "../shared/types.ts";

/** A placeholder that lets every screen run: units walk their paths, stop at the first enemy and wear each other down. */
const SPEED: Record<Kind, number> = { heavy: 4, light: 5, skirmisher: 6, cavalry: 11, lightCavalry: 12 };
const STEP = 0.2;
const LONGEST = 300;

export const simulate: Simulate = (scenario, plans) => {
  const { units } = scenario;
  const orders = units.map((u) => {
    const order = plans[u.side].find((o) => o.unit === u.id);
    if (!order) throw new Error(`No order for ${u.id}`);
    return order;
  });
  const routes = orders.map((o) => [...o.path]);
  let now: UnitState[] = units.map((u, i) => ({
    ...orders[i].start,
    depth: ranks(u.kind, u.men, orders[i].start.width).depth,
    men: u.men,
    morale: 1,
    doing: "stand",
    foe: -1,
    hit: null,
  }));
  const frames = [now];
  const happenings: Happening[] = [];
  const alive = (s: UnitState) => s.doing !== "rout" && s.doing !== "gone";
  const standing = (side: Side) => now.some((s, i) => units[i].side === side && alive(s));

  while (frames.length * STEP < LONGEST && standing(0) && standing(1)) {
    const time = frames.length * STEP;
    const before = now;
    const nearest = (i: number) => {
      let best = -1;
      let gap = Infinity;
      before.forEach((o, j) => {
        if (units[j].side === units[i].side || !alive(o)) return;
        const d = Math.hypot(o.at.x - before[i].at.x, o.at.y - before[i].at.y);
        if (d < gap) [best, gap] = [j, d];
      });
      return { best, gap };
    };
    now = before.map((s, i): UnitState => {
      if (s.doing === "gone") return s;
      const walk = (to: Vec, speed: number) => {
        const [dx, dy] = [to.x - s.at.x, to.y - s.at.y];
        const far = Math.hypot(dx, dy);
        const go = Math.min(far, speed * STEP);
        return { there: far <= go, at: far ? { x: s.at.x + (dx / far) * go, y: s.at.y + (dy / far) * go } : s.at, facing: far > 0.1 ? Math.atan2(dy, dx) : s.facing };
      };
      const speed = SPEED[units[i].kind];
      if (s.doing === "rout") {
        const away = forward(units[i].side === 0 ? -Math.PI / 2 : Math.PI / 2);
        const at = { x: s.at.x + away.x * speed * STEP, y: s.at.y + away.y * speed * STEP };
        const out = at.y < 0 || at.y > scenario.ground.height;
        return { ...s, at, facing: Math.atan2(away.y, away.x), doing: out ? "gone" : "rout", foe: -1, hit: null };
      }
      const { best, gap } = nearest(i);
      if (best >= 0 && gap < (s.depth + before[best].depth) / 2 + 12) {
        const foe = before[best];
        if (s.doing !== "fight") happenings.push({ time, kind: "contact", unit: i, foe: best, at: s.at });
        const hits = before.reduce((n, o, j) => n + (o.foe === i && alive(o) ? units[j].quality ?? 1 : 0), 0);
        const men = Math.max(0, s.men - hits * 1.2 * STEP);
        const morale = Math.max(0, 1 - (1 - men / units[i].men) * 2.5);
        if (morale === 0) happenings.push({ time, kind: "break", unit: i, foe: best, at: s.at });
        return { ...s, men, morale, facing: Math.atan2(foe.at.y - s.at.y, foe.at.x - s.at.x), doing: morale ? "fight" : "rout", foe: best, hit: "front" };
      }
      const next = routes[i][0];
      if (!next) return { ...s, doing: "stand", foe: -1, hit: null };
      const { there, at, facing } = walk(next, speed);
      if (there) routes[i].shift();
      const { end } = orders[i];
      if (!there || routes[i].length || !end) return { ...s, at, facing, doing: "march", foe: -1, hit: null };
      return { ...s, at, ...end, depth: ranks(units[i].kind, s.men, end.width).depth, doing: "march", foe: -1, hit: null };
    });
    frames.push(now);
  }

  const lost = [0, 0] as [number, number];
  units.forEach((u, i) => (lost[u.side] += u.men - now[i].men));
  const winner = standing(0) === standing(1) ? null : standing(0) ? 0 : 1;
  const why = winner === null ? "Evening came before either army broke." : `${scenario.armies[winner === 0 ? 1 : 0].name} broke and ran.`;
  return { step: STEP, frames, happenings, outcome: { winner, time: (frames.length - 1) * STEP, why, lost: [Math.round(lost[0]), Math.round(lost[1])] } };
};
