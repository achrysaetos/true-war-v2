import "./style.css";
import { battles } from "../battles/all.ts";
import { type OpenBattle, openBattle } from "./battle.ts";
import { element, find } from "./dom.ts";

let open: OpenBattle | null = null;

/** The address names the battle, as in #cannae. The first one opens when it names none. */
async function show() {
  open?.dispose();
  open = null;
  open = await openBattle(battles.find((b) => `#${b.id}` === location.hash) ?? battles[0]);
  open.sound(sound);
}

addEventListener("keydown", (e) => {
  if (e.code !== "Space" || e.target instanceof HTMLButtonElement) return;
  const pause = find("page").querySelector<HTMLButtonElement>(".pause");
  if (pause) (e.preventDefault(), pause.click());
});

/** Sound wakes at the first press by itself. The choice to go without it is kept. */
let sound = true;
try {
  sound = localStorage.getItem("silent") !== "yes";
} catch {
  // A page without storage still plays.
}
const button = element("button", { className: "sound", onclick: () => ((sound = !sound), tell()) });
function tell() {
  button.textContent = sound ? "Sound on" : "Sound off";
  button.setAttribute("aria-pressed", String(sound));
  open?.sound(sound);
  try {
    localStorage.setItem("silent", sound ? "no" : "yes");
  } catch {
    // A page without storage still plays.
  }
}
tell();
document.body.append(button);

let last = performance.now();
function frame(now: number) {
  open?.tick(Math.min(0.1, (now - last) / 1000));
  last = now;
  requestAnimationFrame(frame);
}

// One battle opens or closes at a time, however fast the address changes.
let queue = show();
addEventListener("hashchange", () => (queue = queue.then(show)));
requestAnimationFrame(frame);
