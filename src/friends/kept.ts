import type { Named } from "./fields.ts";
import type { Plan, Side } from "../shared/types.ts";

/** A plan that somebody here has sealed, or has given in answer to a seal. */
export interface Kept {
  /** The rules it was made under. */
  rules: string;
  battle: Named;
  side: Side;
  seal: string;
  plan: Plan;
}
/** A sealed plan of the player's own, and the first answer that came. No later one counts. */
export interface Secret extends Kept {
  key: string;
  answer?: { from: string; plan: Plan };
}
/** An answer to a friend's seal, and his plan once it has been opened. */
export interface Answered extends Kept {
  to: string;
  theirs?: { from: string; plan: Plan };
}
interface Drawer {
  name: string;
  sealed: Secret[];
  answers: Answered[];
}

const NAME = "friends";
/** Plans of this many battles are kept. The oldest go first. */
const MOST = 60;
let drawer: Drawer = { name: "", sealed: [], answers: [] };
/** Whether this browser remembers anything once the page is closed. */
export let lasting = true;

/** Another tab may have sealed something since, so the drawer is opened afresh each time. */
export function kept(): Readonly<Drawer> {
  try {
    drawer = { ...drawer, ...JSON.parse(localStorage.getItem(NAME) ?? "{}") };
  } catch {
    lasting = false;
  }
  return drawer;
}

function put(change: Partial<Drawer>) {
  drawer = { ...kept(), ...change };
  try {
    localStorage.setItem(NAME, JSON.stringify(drawer));
    lasting = true;
  } catch {
    lasting = false;
  }
}

const first = <T extends Kept>(one: T, all: readonly T[]) => [one, ...all.filter((k) => k.seal !== one.seal)].slice(0, MOST);
export const keepName = (name: string) => put({ name });
export const keepSealed = (one: Secret) => put({ sealed: first(one, kept().sealed) });
export const keepAnswer = (one: Answered) => put({ answers: first(one, kept().answers) });
/** Takes a plan back that nobody has been told of. */
export const drop = (seal: string) => put({ sealed: kept().sealed.filter((s) => s.seal !== seal), answers: kept().answers.filter((a) => a.seal !== seal) });
