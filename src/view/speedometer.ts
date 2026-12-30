import type { Pace } from "./pace.ts";

/** Milliseconds between two pictures from which a watcher sees a halt, and those after which the page was simply hidden. */
const HALT = 50, HIDDEN = 3000;
/** Every gap is counted by whole milliseconds up to here. */
const MOST = 400;

/** The pictures of one part of the game: how many took so many milliseconds. */
interface Tally { gaps: Uint32Array; worst: number; halts: number; page: number; count: number }

export interface Speedometer {
  /** Takes the time since the last picture, what is on show, and the page's own work on it, all in milliseconds. */
  note(part: string, gap: number, page: number): void;
  dispose(): void;
}

/** Counts how smoothly each part of a battle is drawn, and shows it once F has been pressed. */
export function speedometer(host: HTMLElement, pace: () => Pace, machine: () => string): Speedometer {
  const stop = new AbortController(), tallies = new Map<string, Tally>(), panel = Object.assign(document.createElement("div"), { hidden: true }), said = document.createElement("div");
  const copy = Object.assign(document.createElement("button"), { textContent: "Copy" });
  panel.style.cssText = "position:absolute;left:16px;bottom:72px;font:14px/1.5 sans-serif;color:#2e2622;background:#f7f3eaee;padding:8px 12px;z-index:9;white-space:pre-line;font-variant-numeric:tabular-nums";
  copy.style.cssText = "min-height:32px;padding:0;text-decoration:underline";
  panel.append(said, copy);
  host.append(panel);

  const between = ({ gaps, count }: Tally, share: number): number => {
    let seen = 0;
    return gaps.findIndex((n) => (seen += n) >= count * share);
  };
  const report = (): string => {
    const { ms, level } = pace(), lines = [`${Math.round(1000 / ms)} pictures a second, quality ${level ? `lowered ${level} of 5` : "full"}`];
    for (const [part, t] of tallies) lines.push(`${part}: ${Math.round(1000 / Math.max(1, between(t, 0.5)))} a second, 1 in 20 slower than ${between(t, 0.95)} ms, ${t.halts} halts, longest ${Math.round(t.worst)} ms, page ${(t.page / t.count).toFixed(1)} ms`);
    return [...lines, machine()].join("\n");
  };
  const write = (): void => void (said.textContent = report());
  copy.addEventListener("click", () => navigator.clipboard.writeText(report()).then(() => (copy.textContent = "Copied"), () => getSelection()?.selectAllChildren(said)));
  // a drag over the panel is no drag over the field
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  addEventListener("keydown", (e) => e.code === "KeyF" && !e.ctrlKey && !e.metaKey && !e.altKey && ((panel.hidden = !panel.hidden), (copy.textContent = "Copy"), write()), { signal: stop.signal });
  const timer = setInterval(() => panel.hidden || write(), 1000);
  return {
    note(part, gap, page) {
      if (gap > HIDDEN) return;
      const t = tallies.get(part) ?? { gaps: new Uint32Array(MOST + 1), worst: 0, halts: 0, page: 0, count: 0 };
      tallies.set(part, t);
      t.gaps[Math.min(MOST, Math.round(gap))]!++;
      t.worst = Math.max(t.worst, gap);
      if (gap > HALT) t.halts++;
      t.page += page;
      t.count++;
    },
    dispose: () => (stop.abort(), clearInterval(timer), panel.remove()),
  };
}
