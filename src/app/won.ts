/** What the player won with: the plan the commander left, or one of his own, which counts for more. */
export type Win = "given" | "drawn";

const NAME = "won";
const all = (): Record<string, Win> => {
  try {
    return JSON.parse(localStorage.getItem(NAME) ?? "{}");
  } catch {
    // Nothing can be read, so nothing is claimed.
    return {};
  }
};

/** How a battle was won, by the name its plans are kept under. */
export const winAt = (name: string): Win | undefined => all()[name];

export function win(name: string, how: Win) {
  const wins = all();
  if (wins[name] === "drawn" || wins[name] === how) return;
  try {
    localStorage.setItem(NAME, JSON.stringify({ ...wins, [name]: how }));
  } catch {
    // A page without storage still plays.
  }
}

/** The plans that beaten generals have come back with, by the names their tries are kept under. */
const RETURNED = "returned";
const returned = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(RETURNED) ?? "[]");
  } catch {
    return [];
  }
};
export const hasReturned = (name: string) => returned().includes(name);
export function comeBack(name: string) {
  if (hasReturned(name)) return;
  try {
    localStorage.setItem(RETURNED, JSON.stringify([...returned(), name]));
  } catch {
    // A page without storage still plays.
  }
}

/** Whether a general beaten in this battle has come back with a plan that is not beaten yet. */
export const isBack = (battle: string) => returned().some((name) => name.replace(/-\d+$/, "") === battle && !winAt(name));

/** Whether plans are kept under this name. */
export function begun(name: string): boolean {
  try {
    return localStorage.getItem(`plan-${name}`) !== null;
  } catch {
    return false;
  }
}

/** Nobody has fought here yet. */
export function newcomer(): boolean {
  try {
    return !Object.keys(localStorage).some((k) => k.startsWith("plan-"));
  } catch {
    return true;
  }
}
