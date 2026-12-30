import "./page.css";
import type { Match } from "../app/battle.ts";
import type { Leaf } from "../atlas/atlas.ts";
import { svg } from "../app/dom.ts";
import { h } from "../atlas/dom.ts";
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
  return {
    scenario,
    keep: `${war.id}-${at + 1}`,
    onward: (_, recording) => {
      const army = { label: "Back to the army", go: go(address(war, at)) };
      if (recording.outcome.winner !== 0) return [army];
      const again = progress.rolls.length > at + 1;
      const march = () => {
        keep(war, marchOn(progress, at, after(rollBefore(progress, at), chapter, rows, scenario, recording)));
        location.hash = address(war, at + 1);
      };
      return [{ label: again ? `March on, and fight ${war.chapters[at + 1].battle.title} anew` : "March on", go: march, main: true }];
    },
  };
}

/** The army between two battles: who is left, what they have done, and where the new men go. */
export function army(war: War, at: number, turn: (id: string) => void): Leaf {
  const progress = kept(war);
  const chapter: Chapter | undefined = war.chapters[at];
  const el = h("div", { class: chapter ? "army" : "army over" });
  const reached = progress.rolls.length;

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
    const joined = chapter?.joined;
    const fill = (id: string) => () => {
      progress.filled[at] = filled.includes(id) ? filled.filter((f) => f !== id) : [...filled, id];
      keep(war, progress);
      draw();
      el.querySelector<HTMLButtonElement>(`[data-body="${id}"] button`)?.focus();
    };
    el.replaceChildren(
      h("header", {}, nav, h("h1", {}, chapter ? chapter.battle.title : "The war is won", chapter && " ", chapter && h("span", {}, chapter.battle.date)), h("p", {}, chapter ? chapter.story : war.end)),
      ...(chapter && at ? [h("p", { class: "since" }, `What they did at ${inside(war.chapters[at - 1].battle.title)}, and who is left`)] : []),
      h("ol", { class: "roll" }, ...rows.map((row) => line(row, !chapter, !!joined, left, filled.includes(row.id), fill(row.id)))),
      h(
        "footer",
        {},
        h("p", {}, ...(joined ? advice(joined, left, rows) : [chapter ? MARKS : `A body that was not at the last battle is shown as it stood after its own last one.`])),
        chapter ? h("button", { class: "main", onclick: go(address(war, at, "battle")) }, `Lead them to ${inside(chapter.battle.title)}`) : null,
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

/** Said until there is something else to decide. */
const MARKS = "A body earns a mark in every battle it fights without breaking. Each makes it a tenth stronger. The fallen do not come back.";

const advice = ({ men, who }: NonNullable<Chapter["joined"]>, left: number, rows: Row[]) =>
  left < men && !left
    ? [`All ${count(men)} new men have their places.`]
    : rows.every((r) => r.old + r.fresh === r.places)
      ? [`Every place is filled.`]
      : [`${count(men)} ${who} have joined you${left < men ? `, and ${count(left)} still wait for a place` : ""}. A body that takes them in loses a mark, a tenth of its strength.`];

/** One body: its name and marks, its ranks with the empty places, and the last thing it did, or all of them once the war is over. */
function line(row: Row, over: boolean, open: boolean, left: number, filled: boolean, fill: () => void) {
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
      over ? h("ol", { class: "history" }, ...deeds.map((d) => h("li", {}, h("i", {}, d.battle), d.what))) : last && h("p", { title: deeds.map((d) => `${d.battle}: ${d.what}`).join("\n") }, last.what),
    ),
    ranks(row),
    h("p", { class: "count" }, h("b", {}, count(old + fresh)), old + fresh < places ? ` of ${count(places)} men` : " men"),
    open && empty > 0 && (filled || left > 0)
      ? h("button", { "aria-pressed": String(filled), onclick: fill }, filled ? "Send back" : `Add ${count(Math.min(empty, left))}`)
      : h("span"),
  );
}

/** The marks a body has earned, and the ones it can still earn. */
const sprigs = (marks: number) =>
  svg(
    "svg",
    { class: "marks-of", viewBox: `0 0 ${MOST_MARKS * 13} 16`, role: "img", "aria-label": spelled(marks) },
    ...Array.from({ length: MOST_MARKS }, (_, i) => svg("path", { class: i < marks ? "earned" : "", d: `M${i * 13 + 6} 15 C${i * 13 + 0.5} 10 ${i * 13 + 1.5} 4 ${i * 13 + 6} 1 C${i * 13 + 10.5} 4 ${i * 13 + 11.5} 10 ${i * 13 + 6} 15Z` })),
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
