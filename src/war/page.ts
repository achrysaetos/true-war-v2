import "./page.css";
import type { Match } from "../app/battle.ts";
import type { Leaf } from "../atlas/atlas.ts";
import { svg } from "../app/dom.ts";
import { h } from "../atlas/dom.ts";
import { PLAIN } from "./deeds.ts";
import { type Chapter, count, field, marchOn, MOST_MARKS, muster, survivors, type Progress, type Row, rollBefore, spelled, after, type War } from "./war.ts";

/** Marks to a line in the drawing of a body, and lines from its first rank to its last. */
const FILES = 40;
const RANKS = 5;

const store = (war: War) => `war-${war.id}`;
function kept(war: War): Progress {
  try {
    const { rolls, filled }: Progress = JSON.parse(localStorage.getItem(store(war))!);
    if (rolls.length <= war.chapters.length && Array.isArray(filled)) return { rolls, filled };
  } catch {
    // Nothing kept, or by an older version: the war begins.
  }
  return { rolls: [], filled: [] };
}
function keep(war: War, progress: Progress) {
  try {
    localStorage.setItem(store(war), JSON.stringify(progress));
  } catch {
    // A page without storage plays one battle at a time.
  }
}

/** Chapters are counted from 1 in an address. */
const address = (war: War, at: number, ...rest: string[]) => [`#${war.id}`, at + 1, ...rest].join("/");
const go = (to: string) => () => (location.hash = to);

/** The chapter an address names, or the furthest one reached. Past the last one lies the end of the war. */
export function chapterAt(war: War, named?: string): number {
  const { rolls } = kept(war);
  const at = Number(named) - 1;
  return Number.isInteger(at) && at >= 0 && at <= rolls.length ? at : rolls.length;
}

/** The battle of a chapter as the army now comes to it. */
export function matchOf(war: War, at: number): Match {
  const chapter = war.chapters[at];
  const progress = kept(war);
  const { rows } = muster(war, chapter, rollBefore(progress, at), progress.filled[at] ?? []);
  const scenario = field(war, chapter, rows);
  const back = { label: "Back to the army", go: go(address(war, at)) };
  return {
    scenario,
    back: [back],
    keep: `${war.id}-${at + 1}`,
    stake: ({ outcome }, turned) => {
      if (outcome.winner !== 0) return "Your army is as it was before the battle.";
      if (turned) return "To march on, win without new orders.";
      return at + 1 < war.chapters.length ? `Those you lost will be missing at ${inside(war.chapters[at + 1].battle.title)}, and about as many again lie wounded.` : "";
    },
    onward: (_, recording) => {
      if (recording.outcome.winner !== 0) return [back];
      const again = progress.rolls.length > at + 1;
      const march = () => {
        keep(war, marchOn(progress, at, after(rollBefore(progress, at), chapter, rows, scenario, recording)));
        location.hash = address(war, at + 1);
      };
      return [{ label: again ? `March on, and fight ${inside(war.chapters[at + 1].battle.title)} anew` : at + 1 < war.chapters.length ? "March on" : "End the war", go: march, main: true }];
    },
  };
}

/** The army between two battles: who is left, what they have done, and where the new men go. */
export function army(war: War, at: number, turn: (id: string) => void): Leaf {
  const progress = kept(war);
  const chapter: Chapter | undefined = war.chapters[at];
  const el = h("div", { class: chapter ? "army" : "army over" });
  const reached = progress.rolls.length;
  const general = chapter?.battle.armies.find((a) => a.name === war.army)!.general;

  const nav = h(
    "nav",
    { "aria-label": "Battles of the war" },
    h("small", {}, war.title),
    ...war.chapters.map((c, i) => h("button", { disabled: i > reached, "aria-current": i === at ? "true" : undefined, onclick: go(address(war, i)) }, c.battle.title)),
    h("button", { class: "away", onclick: go("") }, "Back to the atlas"),
  );

  function draw() {
    const filled = progress.filled[at] ?? [];
    const { rows, left } = chapter ? muster(war, chapter, rollBefore(progress, at), filled) : { rows: survivors(war, progress), left: 0 };
    const joined = chapter?.joined ?? 0;
    const fill = (id: string) => () => {
      progress.filled[at] = filled.includes(id) ? filled.filter((f) => f !== id) : [...filled, id];
      keep(war, progress);
      draw();
      el.querySelector<HTMLButtonElement>(`[data-body="${id}"] button`)?.focus();
    };
    el.replaceChildren(
      h("header", {}, nav, h("h1", {}, chapter ? chapter.battle.title : "The war is won", chapter && " ", chapter && h("span", {}, chapter.battle.date)), h("p", {}, chapter ? chapter.story : war.end)),
      ...(joined ? [h("p", { class: "ask", role: "status" }, ...asked(joined, left, rows))] : []),
      ...(chapter ? [h("p", { class: "heads", "aria-hidden": "true" }, h("span", {}, at ? `At ${inside(war.chapters[at - 1].battle.title)}` : ""), h("span", {}, at ? "Who can march on" : "Your men"), h("span", {}, `In ${general}'s plan`))] : []),
      h("ol", { class: "roll" }, ...rows.map((row) => line(row, chapter?.next[row.id], !!joined, left, filled.includes(row.id), fill(row.id)))),
      h(
        "footer",
        {},
        h("p", {}, ...(chapter ? [sprigs(1, 1), MARKS] : ["A body that was not at the last battle is shown as it stood after its own last one."])),
        chapter ? h("button", { class: "main", onclick: go(address(war, at, "battle")) }, `Lead them to ${inside(chapter.battle.title)}`) : h("button", { onclick: go(address(war, 0)) }, "Begin the war again"),
      ),
    );
  }
  draw();
  const places = war.chapters.map((c) => c.battle.id);
  turn(places[at] ?? places[reached - 1]);
  const pick = (id: string) => places.indexOf(id) <= reached && go(address(war, places.indexOf(id)))();
  return { el, places, pick };
}

/** A name as it stands inside a sentence. */
const inside = (title: string) => title.replace(/^The /, "the ");

const MARKS = "An honour for every battle a body fights without breaking. For each man who falls, about one more is too badly wounded to march on.";

/** The one decision between two battles, and what is left of it. */
const asked = (joined: number, left: number, rows: Row[]) =>
  rows.every((r) => r.old + r.fresh === r.places)
    ? [h("b", {}, "Every place is filled.")]
    : !left
      ? [h("b", {}, `All ${count(joined)} new men have their places.`), " Send some back to choose again."]
      : left < joined
        ? [h("b", {}, `${count(left)} new men are left.`), " Who gets them?"]
        : [h("b", {}, `${count(joined)} new men have joined you,`), " too few for every empty place. Who gets them?"];

/** One body: its name and marks, its ranks with the empty places, the last thing it did and the next it has to do. Once the war is over, all that it did. */
function line(row: Row, next: string | undefined, open: boolean, left: number, filled: boolean, fill: () => void) {
  const { name, places, old, fresh, marks, deeds } = row;
  const [last] = deeds.slice(-1);
  const empty = places - old;
  return h(
    "li",
    { "data-body": row.id },
    h(
      "div",
      { class: "who" },
      h("h2", {}, name, sprigs(marks)),
      next ? last && h("p", {}, last.what) : h("p", {}, remembered(deeds)),
    ),
    h("div", {}, ranks(row), h("p", { class: "count" }, h("b", {}, count(old + fresh)), old + fresh < places ? ` of ${count(places)} men` : " men")),
    next && h("p", { class: "next" }, next),
    open && empty > 0 && (filled || left > 0)
      ? h("button", { "aria-pressed": String(filled), onclick: fill }, filled ? "Send back" : `Add ${count(Math.min(empty, left))}`)
      : h("span"),
  );
}

/** What a body did in the whole war, without the battles in which it only did its duty. */
const remembered = (deeds: Row["deeds"]) =>
  deeds.filter((d) => !PLAIN.includes(d.what)).map((d) => `${d.what} at ${inside(d.battle)}.`).join(" ") || "Held its ground to the end.";

/** The marks a body has earned, and the ones it can still earn. */
const sprigs = (marks: number, most = MOST_MARKS) =>
  svg(
    "svg",
    { class: "marks-of", style: `width: ${(most * 34) / MOST_MARKS}px`, viewBox: `0 0 ${most * 13} 16`, role: "img", "aria-label": spelled(marks) },
    ...Array.from({ length: most }, (_, i) => svg("path", { class: i < marks ? "earned" : "", d: `M${i * 13 + 6} 15 C${i * 13 + 0.5} 10 ${i * 13 + 1.5} 4 ${i * 13 + 6} 1 C${i * 13 + 10.5} 4 ${i * 13 + 11.5} 10 ${i * 13 + 6} 15Z` })),
  ) as unknown as HTMLElement;

/** The body as it will stand: as wide as ever, with its rear ranks missing. New men are drawn hollow. */
function ranks({ places, old, fresh }: Row) {
  const dots = FILES * RANKS;
  const [veterans, all] = [Math.round((old / places) * dots), Math.round(((old + fresh) / places) * dots)];
  const row = (from: number, to: number, name: string) => {
    let d = "";
    for (let i = from; i < to; i++) d += `M${(i % FILES) * 5 + 1} ${Math.floor(i / FILES) * 6 + 1}h3v4h-3z`;
    return svg("path", { class: name, d });
  };
  return svg("svg", { class: "ranks", viewBox: `0 0 ${FILES * 5} ${RANKS * 6}`, "aria-hidden": "true" }, row(0, veterans, "old"), row(veterans, all, "fresh"), row(all, dots, "gone")) as unknown as HTMLElement;
}
