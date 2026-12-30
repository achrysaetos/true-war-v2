import type { CreateField, FieldView, Part, Scenario, Vec } from "../shared/types.ts";
import { createBlocks } from "./blocks.ts";

/** Seconds a picture must have stood before it is worth making again. One lost sooner would be lost again. */
const WORTH = 20;
/** Kept while soldiers are being drawn. Found by a page that has just opened, it means the last one died of it. */
const MARK = "drawing";

type Paint = (host: HTMLElement, scenario: Scenario, lost: () => void) => Promise<FieldView>;

/**
 * Makes a painter that outlives its graphics chip. A phone takes the chip away from a page in the background, and closes a page
 * that needs too much memory. The first is painted anew, and after the second there are blocks.
 */
export const lasting = (paint: Paint): CreateField => async (host, scenario) => {
  let mode: "plan" | "watch" = "plan", loud: boolean | undefined, asked: { words: Vec; men: Vec[] } | { places: Vec[]; part: Part } | undefined;
  let gone = false, away = false, since = 0;
  const note = noteOf();
  const blocks = async (): Promise<FieldView> => ({ ...(await createBlocks(host, scenario)), flat: "stopped" });
  const make = async (): Promise<FieldView> => {
    since = performance.now();
    note.set(!document.hidden);
    const made = await paint(host, scenario, () => void replace());
    if (made.flat) note.set(false);
    return made;
  };
  const seen = () => new Promise<void>((r) => (document.hidden ? document.addEventListener("visibilitychange", () => r(), { once: true }) : r()));
  async function replace() {
    if (gone || away) return;
    away = true;
    const worth = performance.now() - since > WORTH * 1000;
    await seen();
    if (gone) return;
    view.dispose();
    note.set(false);
    const next = await (worth ? make().catch(blocks) : blocks());
    if (gone) return next.dispose();
    next.look(mode);
    if (loud !== undefined) next.sound(loud);
    if (asked) "words" in asked ? next.clearOf(asked.words, asked.men) : next.frame(asked.places, asked.part);
    view = next;
    away = false;
  }
  const turned = () => !view.flat && note.set(!document.hidden);
  const left = () => note.set(false);

  const died = note.get();
  note.set(false);
  let view = await (died ? blocks() : make());
  document.addEventListener("visibilitychange", turned);
  addEventListener("pagehide", left);
  return {
    get flat() {
      return view.flat;
    },
    show: (recording, time, times) => void (away || view.show(recording, time, times)),
    shown: () => view.shown?.() ?? Promise.resolve(),
    look(how) {
      mode = how;
      asked = undefined;
      view.look(how);
    },
    clearOf(words, men) {
      asked = { words, men };
      view.clearOf(words, men);
    },
    frame(places, part) {
      asked = { places, part };
      view.frame(places, part);
    },
    toScreen: (p) => view.toScreen(p),
    toGround: (p) => view.toGround(p),
    unitAt: (p) => view.unitAt(p),
    zoom: (at, factor, to) => view.zoom(at, factor, to),
    pace: () => (away ? 0 : view.pace()),
    sound(on) {
      loud = on;
      view.sound(on);
    },
    dispose() {
      gone = true;
      document.removeEventListener("visibilitychange", turned);
      removeEventListener("pagehide", left);
      note.set(false);
      if (!away) view.dispose();
    },
  };
};

/** A mark that this tab keeps when its page dies. */
function noteOf() {
  return {
    get() {
      try {
        return sessionStorage.getItem(MARK) !== null;
      } catch {
        return false;
      }
    },
    set(on: boolean) {
      try {
        if (on) sessionStorage.setItem(MARK, "yes");
        else sessionStorage.removeItem(MARK);
      } catch {
        // A page without storage tries again each time.
      }
    },
  };
}
