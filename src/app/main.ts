import "./style.css";
import { Atlas } from "../atlas/atlas.ts";
import { battles } from "../battles/all.ts";
import type { Ground } from "../shared/types.ts";
import type { Page } from "./battle.ts";
import { element, find } from "./dom.ts";
import { doors, placeAt } from "./ways.ts";
import { begun, isBack, newcomer, winAt } from "./won.ts";

let open: (Page & { over?: string; part?: Ground }) | null = null;
const atlas = new Atlas(battles, doors, (address) => (location.hash = address), { newcomer, winAt: (address) => winAt(address.replace("/", "-")), isBack: (address) => isBack(address.replace("/", "-")), begun: (address) => begun(address.replace("/", "-")) });
/** What a screen writes over the field. */
const marks = [find("page"), find("plan")];

/** The address says what is open, as in #cannae. The atlas lies open when it leads nowhere. */
async function show() {
  const wanted = placeAt(location.hash);
  corner.hidden = true;
  const sheet = !wanted || "leaf" in wanted;
  let country = "";
  if (sheet) atlas.lay(wanted?.leaf((id) => atlas.turn((country = id))) ?? null);
  // From one battlefield to another the way leads over the map.
  const leaves = sheet || (!!open?.over && !!wanted.over && open.over !== wanted.over);
  if (leaves && open) {
    open.sound(false);
    for (const m of marks) m.hidden = true;
    if (open.over) await atlas.rise(open.over, open.part);
  }
  open?.dispose();
  open = null;
  for (const m of marks) m.hidden = false;
  if (sheet) {
    if (!atlas.shown) atlas.show();
    // The atlas rises over the battle just fought, which need not be where the new page belongs.
    return atlas.turn(country);
  }
  const opening = wanted.open().then((page) => (open = { ...page, over: wanted.over }).sound(sound));
  try {
    await (atlas.shown && wanted.over ? atlas.fall(wanted.over, opening, wanted.part) : opening);
    atlas.close();
    corner.hidden = false;
  } catch (why) {
    console.error(why);
    history.replaceState(null, "", "#");
    atlas.show(wanted.over, "The battlefield could not be drawn. Try again, or reload the page.");
  }
}

/** The buttons that keys press while a battle is watched. */
const KEYS: Record<string, string> = { Space: ".pause", Enter: ".result", Digit1: ".slower", Digit2: ".faster" };
addEventListener("keydown", (e) => {
  // A button pressed with the mouse keeps the focus, but whoever then presses Space or Enter means the battle.
  if (!(e.code in KEYS) || e.ctrlKey || e.metaKey || e.altKey || (!e.code.startsWith("Digit") && e.target instanceof HTMLButtonElement && e.target.matches(":focus-visible"))) return;
  const button = find("page").querySelector<HTMLButtonElement>(KEYS[e.code]);
  if (!button) return;
  e.preventDefault();
  // a key still held from the screen before means nothing here
  if (!e.repeat) button.click();
});
// Without this, Space after a press on Faster would press Faster again.
addEventListener("click", (e) => e.detail && e.target instanceof HTMLElement && e.target.matches(".pause, .faster, .slower") && e.target.blur());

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
find("opening").remove();

let last = performance.now();
function frame(now: number) {
  // asked for first, so that a picture that fails is not the last one
  requestAnimationFrame(frame);
  const seconds = Math.min(0.1, (now - last) / 1000);
  last = now;
  open?.tick(seconds);
  atlas.frame(seconds);
}

// One battle opens or closes at a time, however fast the address changes.
const failed = (why: unknown) => console.error(why);
let queue = show().catch(failed);
addEventListener("hashchange", () => (queue = queue.then(show).catch(failed)));
requestAnimationFrame(frame);
