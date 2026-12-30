import type { Pace } from "./pace.ts";

/** Shows how smoothly the field is drawn while F has been pressed. Answers with a way to stop. */
export function speedometer(host: HTMLElement, pace: () => Pace): () => void {
  const stop = new AbortController(), label = Object.assign(document.createElement("div"), { hidden: true });
  label.style.cssText = "position:absolute;left:16px;bottom:16px;font:14px sans-serif;color:#2e2622;background:#f7f3eacc;padding:4px 8px;z-index:9;pointer-events:none";
  host.append(label);
  const write = (): void => {
    const { ms, level } = pace();
    label.textContent = `${Math.round(1000 / ms)} pictures a second, quality ${level ? `lowered ${level} of 5` : "full"}`;
  };
  addEventListener("keydown", (e) => e.code === "KeyF" && !e.ctrlKey && !e.metaKey && !e.altKey && ((label.hidden = !label.hidden), write()), { signal: stop.signal });
  const timer = setInterval(() => label.hidden || write(), 500);
  return () => (stop.abort(), clearInterval(timer), label.remove());
}
