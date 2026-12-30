import "./style.css";
import { Atlas } from "../atlas/atlas.ts";
import { battles } from "../battles/all.ts";
import { type OpenBattle, openBattle } from "./battle.ts";
import { element, find } from "./dom.ts";

let open: (OpenBattle & { id: string }) | null = null;
const atlas = new Atlas(battles, (id) => (location.hash = id));
/** What a screen writes over the field. */
const marks = [find("page"), find("plan")];

/** The address names the battle, as in #cannae. The atlas lies open when it names none. */
async function show() {
  const wanted = battles.find((b) => `#${b.id}` === location.hash);
  corner.hidden = true;
  if (!wanted && open) {
    open.sound(false);
    for (const m of marks) m.hidden = true;
    await atlas.rise(open.id);
  }
  open?.dispose();
  open = null;
  for (const m of marks) m.hidden = false;
  if (!wanted) return atlas.shown || atlas.show();
  const opening = openBattle(wanted).then((battle) => (open = { ...battle, id: wanted.id }).sound(sound));
  try {
    await (atlas.shown ? atlas.fall(wanted.id, opening) : opening);
    corner.hidden = false;
  } catch (why) {
    console.error(why);
    history.replaceState(null, "", "#");
    atlas.show(wanted.id, "The battlefield could not be drawn. Try again, or reload the page.");
  }
}

addEventListener("keydown", (e) => {
  // A button pressed with the mouse keeps the focus, but whoever then presses Space means the battle.
  if (e.code !== "Space" || (e.target instanceof HTMLButtonElement && e.target.matches(":focus-visible"))) return;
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
const corner = element("nav", { className: "corner", hidden: true }, element("button", { textContent: "Atlas", onclick: () => (location.hash = "") }), button);
document.body.append(atlas.el, corner);

let last = performance.now();
function frame(now: number) {
  const seconds = Math.min(0.1, (now - last) / 1000);
  open?.tick(seconds);
  atlas.frame(seconds);
  last = now;
  requestAnimationFrame(frame);
}

// One battle opens or closes at a time, however fast the address changes.
let queue = show();
addEventListener("hashchange", () => (queue = queue.then(show)));
requestAnimationFrame(frame);
