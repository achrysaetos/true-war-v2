import type { Formation, Order, Plan, Vec } from "../shared/types.ts";
import { ARMIES, GROUNDS, TROOPS } from "./stock.ts";

/** One army as the player asks for it. */
export interface Host {
  /** Whose army it is: a side of a battle in the game, as in "cannae/rome". */
  army: string;
  /** Its bodies of men: who they are, and how many bodies of them. */
  bodies: [people: string, many: number][];
}

/** Everything a battle of the player's own is raised from. Side 0 is the player's, as everywhere. */
export interface Own {
  ground: string;
  hosts: [Host, Host];
  /** The enemy units that the player placed by hand. One with a path or a target follows it, and his general sees to the rest. */
  enemy?: Plan;
}

/** The most bodies in an army. With more the plan can't be read any longer. */
export const MOST = 20;

export const bodiesOf = ({ bodies }: Host) => bodies.reduce((n, [, many]) => n + many, 0);

/** The army as history had it, as many bodies of each kind as it was strong in them. */
export const hostOf = (army: string): Host => ({ army, bodies: ARMIES.get(army)!.bodies.map(([people, many]) => [people, many]) });

const real = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 1e5;
const isPlace = (p: Partial<Vec> | undefined): p is Vec => real(p?.x) && real(p?.y);
const isStart = (f: Partial<Formation> | undefined): f is Formation => isPlace(f?.at) && real(f?.facing) && real(f?.width);
const isOrder = (o: Partial<Order> | null): o is Order => typeof o?.unit === "string" && isStart(o.start) && Array.isArray(o.path) && o.path.length < 1000 && o.path.every(isPlace)
  && [o.target, o.group].every((s) => s === undefined || typeof s === "string") && (o.end === undefined || (real(o.end?.facing) && real(o.end?.width)));

/** Reads a battle that came from outside, such as this browser's store or a friend's letter. Null when it can't be raised. */
export function readOwn(value: unknown): Own | null {
  const { ground, hosts, enemy = [] } = (value ?? {}) as Partial<Own>;
  if (typeof ground !== "string" || !GROUNDS.has(ground) || !Array.isArray(hosts) || hosts.length !== 2 || !Array.isArray(enemy) || !enemy.every(isOrder)) return null;
  const read = (host: Partial<Host> | null): Host | null => {
    if (!host || !ARMIES.has(host.army!) || !Array.isArray(host.bodies)) return null;
    const bodies = host.bodies.flatMap((b): Host["bodies"] => (Array.isArray(b) && TROOPS.has(b[0]) && Number.isInteger(b[1]) && b[1] > 0 ? [[b[0], b[1]]] : []));
    const clean: Host = { army: host.army!, bodies };
    const many = bodiesOf(clean);
    return bodies.length === host.bodies.length && new Set(bodies.map(([p]) => p)).size === bodies.length && many > 0 && many <= MOST ? clean : null;
  };
  const [one, two] = [read(hosts[0]), read(hosts[1])];
  if (!one || !two) return null;
  return { ground, hosts: [one, two], ...(enemy.length && { enemy }) };
}
