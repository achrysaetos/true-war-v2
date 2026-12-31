import { createEnding, type Onward } from "../end/ending.ts";
import { createPlanner } from "../plan/planner.ts";
import { measure } from "../end/measure.ts";
import { nameOf } from "../end/moments.ts";
import { plain } from "../friends/plans.ts";
import { RULES } from "../rules/kinds.ts";
import { simulate } from "../rules/simulate.ts";
import { handheld } from "../shared/handheld.ts";
import { generalsOf } from "../shared/generals.ts";
import { clock, duration, moment } from "../shared/moment.ts";
import { type Attempt, Attempts, stem } from "../replay/attempts.ts";
import { compare } from "../replay/compare.ts";
import { newOrders, placed, standing, under } from "../replay/standing.ts";
import { begun, called, tries } from "../replay/tries.ts";
import type { Plan, Planner, Recording, Scenario, Simulate, UnitState } from "../shared/types.ts";
import { createField } from "../view/field.ts";
import { inksOf } from "../view/inks.ts";
import { createAsking } from "./asking.ts";
import { keepAwake } from "./awake.ts";
import { bar, element, find, heading } from "./dom.ts";
import { win } from "./won.ts";

/** A battle about to be opened, whoever made it: the atlas, a challenge, the player's own hand or a war. */
export interface Match {
  /** As the player leads it, see `led`. The plans in it are the enemy's and the one the player starts from. */
  scenario: Scenario;
  /** The name its drawn plan is kept under. */
  keep: string;
  /** What the plan is called that the player starts from, when it is not the commander's own. */
  opening?: string;
  /** The enemy's plan is not the one the player knows, so its arrows are drawn while planning. */
  news?: boolean;
  /** Ways to other screens offered while planning, such as back to where the battle was put together. */
  back?: Onward[];
  /** The plan that lies drawn when the battle opens, in place of the one drawn last. */
  start?: { plan: Plan; says: string };
  /** Further ways on from the ending of a plan fought without new orders, each a button beside "Change the plan". */
  onward?: (plan: Plan, recording: Recording) => Onward[];
  /** Where a win leads, however it was won, the best way first. Asked when the battle begins, told when it is over. `turned` when new orders were given in the middle of it. */
  next?: (plan: Plan, turned: boolean) => Promise<() => Onward[]>;
  /** Said at the ending about this plan. */
  note?: (plan: Plan, recording: Recording) => string;
  /** What an ending means beyond this battle, said after how it is measured. `turned` when new orders were given in the middle of it. */
  stake?: (recording: Recording, turned: boolean) => string;
  /** Other rules than those of this page, and the file they come from. */
  rules?: { simulate: Simulate; plain: typeof plain; file?: string };
  /** Shows the battle of the starting plan at once. */
  begin?: "watch";
  /** What the plan is for, when it is not to be fought here. The battle is then only a trial. */
  seal?: { label: string; go(plan: Plan): void };
}

type Orders = Pick<Attempt, "plan" | "turns">;

export interface Page {
  /** Draws the next picture. */
  tick(seconds: number): void;
  sound(on: boolean): void;
  dispose(): void;
}

/** Said where the soldiers can't be seen. */
const BLOCKS = {
  cannot: `This browser cannot draw the soldiers, so each unit is a block. ${matchMedia("(pointer: coarse)").matches ? "Safari on iOS 26 and Chrome on newer Android phones can." : "On most computers Chrome, Edge and Firefox can, and Safari from macOS 26 on."}`,
  stopped: "The browser stopped while it drew the soldiers, so each unit is a block for now. Open the battle again to see them.",
};

/** How many times faster a battle runs when the player is in a hurry. */
const HURRY = 3;

const isPhone = () => handheld({ x: innerWidth, y: innerHeight });

/** One battle from its plan to its ending and back, until it is disposed of. */
export async function openBattle({ scenario: given, keep: name, opening, back: away = [], start: handed, news, onward, next, note, stake, rules = { simulate, plain }, begin, seal }: Match): Promise<Page> {
  const [ours, theirs] = given.armies;
  const scenario: Scenario = { ...given, armies: [{ ...ours, plan: rules.plain(ours.plan, given) }, theirs] };
  const fight = ({ plan, turns }: Orders) => rules.simulate(scenario, [plan, scenario.armies[1].plan], turns);
  const beside = new Worker(new URL("./foresight.worker.ts", import.meta.url), { type: "module" });
  const asked = new Map<number, { orders: Orders; answer: (recording: Recording) => void }>();
  /** The battle that would follow from these orders, worked out beside the page, or on it where no worker starts. */
  const foretell = (orders: Orders) => new Promise<Recording>((answer) => {
    const number = asked.size ? Math.max(...asked.keys()) + 1 : 0;
    asked.set(number, { orders, answer });
    if (alone) alone();
    else beside.postMessage({ asked: number, ...orders });
  });
  let alone: (() => void) | undefined;
  beside.onmessage = ({ data }: MessageEvent<{ asked: number; recording: Recording }>) => {
    asked.get(data.asked)?.answer(data.recording);
    asked.delete(data.asked);
  };
  beside.onerror = () => {
    alone = () => {
      for (const { orders, answer } of asked.values()) answer(fight(orders));
      asked.clear();
    };
    alone();
  };
  beside.postMessage({ scenario, file: rules.file });
  const attempts = new Attempts(scenario, name);
  if (begin) attempts.draft = scenario.armies[0].plan;
  if (handed) {
    attempts.draft = handed.plan;
    attempts.keep();
  }
  // it is fought while the field is still being made
  const first = foretell({ plan: attempts.draft, turns: [] });
  const field = await createField(find("field"), scenario);
  const page = find("page");
  for (const [i, ink] of inksOf(scenario).entries()) document.body.style.setProperty(["--ours", "--theirs"][i], ink);

  /** What came of every attempt asked about since the battle was opened. */
  const known = new Map<Attempt, Recording>();
  const recordingOf = (attempt: Attempt) => {
    if (!known.has(attempt)) known.set(attempt, fight(attempt));
    return known.get(attempt)!;
  };
  /** The player is in a hurry, until he says otherwise. */
  let hurried = false;
  const { plan: owned, general } = scenario.armies[0];
  /** The plan the player starts from, fought to the end. It is there for the player to beat. */
  let own: Recording | undefined;
  const isOwn = (plan: Plan) => JSON.stringify(plan) === JSON.stringify(owned);
  const measured = ({ plan, turns }: Attempt, recording: Recording) => measure(scenario, recording, (own ??= !turns.length && isOwn(plan) ? recording : fight({ plan: owned, turns: [] })), !turns.length && isOwn(plan), opening ?? `${general}'s own plan`);
  /** How the plan the player started from won, for whoever lost with another. */
  const lesson = ({ plan, turns }: Attempt, recording: Recording) => {
    if (recording.outcome.winner === 0 || (!turns.length && isOwn(plan))) return undefined;
    const won = (own ??= fight({ plan: owned, turns: [] }));
    if (won.outcome.winner !== 0) return undefined;
    return {
      recording: won,
      whose: opening ?? `${general}'s own plan`,
      watch: (time: number) => {
        const attempt = attempts.fight(owned, []);
        known.set(attempt, won);
        watching(attempt, time, false, false);
      },
    };
  };
  /** Takes the present screen's own marks away. */
  let clear: () => void = () => {};
  /** What runs on every picture until the next screen takes over. */
  let tick: (seconds: number) => void = () => {};

  /** Drawing over the field, from the start or from a moment of an attempt, with the battle that would follow. */
  function drawing(on: Scenario, begin: Plan, orders: (drawn: Plan) => Orders, shown: Recording, texts: HTMLElement, others: Node[], midway?: { time: number; states: UnitState[] }) {
    clear();
    field.look("plan");
    let drawn = orders(begin);
    let recording = shown;
    /** The orders that the recording shows, which lag behind while a line is dragged, and those being worked out beside the page. */
    let fought = drawn;
    let coming: Orders | null = null;
    let left = false;
    /** The place down to which these words fill the upper left corner of the page. */
    const end = (words: string) => {
      const rooms = [...texts.querySelectorAll(words)].map((word) => {
        const letters = document.createRange();
        letters.selectNodeContents(word);
        return letters.getBoundingClientRect();
      });
      return { x: Math.max(...rooms.map((room) => room.right)), y: Math.max(...rooms.map((room) => room.bottom)) };
    };
    const read = () => {
      if (texts.querySelector("p.read")) return;
      texts.querySelectorAll("p").forEach((p) => p.classList.add("read"));
      planner.uncover(end(isPhone() ? "h1, .back" : "h1, .stays, .back"));
    };
    const planner: Planner = createPlanner(find("plan"), field, on, begin, (plan) => {
      drawn = orders(plan);
      read();
    }, midway, undefined, news && !midway);
    // On a phone the story lies over the map, and goes as soon as a finger comes down there.
    const touched = new AbortController();
    find("plan").addEventListener("pointerdown", (e) => e.pointerType === "touch" && isPhone() && read(), { signal: touched.signal });
    let posted: ReturnType<typeof placed> | undefined;
    planner.preview(recording);
    const look = async (ahead: Orders) => {
      coming = ahead;
      const next = await foretell(ahead);
      // The player may have gone on to another screen.
      if (left) return;
      coming = null;
      fought = ahead;
      planner.preview((recording = next));
    };
    const words = new ResizeObserver(() => planner.clearOf(end("p, .back")));
    // Each paragraph too: its width changes when its letters arrive, though the heading may stay as tall as it was.
    for (const e of [texts, ...texts.querySelectorAll("p")]) words.observe(e);
    // The line of advice lies between the buttons at the left and these.
    const buttons = new ResizeObserver(([{ target }]) => find("plan").style.setProperty("--bar", `${innerWidth - Math.min(...[...target.querySelectorAll("button")].map((b) => b.getBoundingClientRect().left))}px`));
    clear = () => {
      left = true;
      touched.abort();
      words.disconnect();
      buttons.disconnect();
      planner.dispose();
    };
    const start = async () => {
      const ahead = drawn, next = fought === ahead ? recording : await foretell(ahead);
      if (left) return;
      const attempt = attempts.fight(ahead.plan, ahead.turns);
      known.set(attempt, next);
      watching(attempt, midway?.time);
    };
    const below = bar(...others, ...(seal && !midway
      ? [element("button", { textContent: "Try it first", onclick: start }), element("button", { className: "main", textContent: seal.label, onclick: () => seal.go(drawn.plan) })]
      : [element("button", { className: "main", textContent: "Fight", onclick: start })]));
    page.replaceChildren(texts, below);
    buttons.observe(below);
    tick = () => {
      if (fought !== drawn && !coming) void look(drawn);
      // From a moment on the men stay as they stood: only the marks over them change.
      if (midway) field.show(shown, midway.time);
      else field.show((posted = placed(scenario, drawn.plan, recording, posted)).recording, 0);
    };
  }

  function planning(shown: Recording) {
    const orders = (drawn: Plan) => {
      const plan = drawn === attempts.draft ? drawn : rules.plain(drawn, scenario);
      if (plan !== attempts.draft) {
        attempts.draft = plan;
        attempts.keep();
      }
      return { plan, turns: [] };
    };
    const texts = heading(scenario.title, scenario.armies[0].story, scenario.date);
    if (handed && attempts.draft === handed.plan) texts.append(element("p", { textContent: handed.says }));
    else if ((!note || seal) && !opening && isOwn(attempts.draft)) texts.append(element("p", { textContent: `The arrows are ${general}'s own plan. ${seal ? "Seal" : "Fight"} it, or draw a better one.` }));
    const marked = generalsOf(scenario).flatMap((unit, side) => (unit ? scenario.armies[side].general : []));
    if (marked.length) texts.append(element("p", { textContent: `A star marks ${marked.length > 1 ? "each general" : marked[0]}. If his unit breaks, his army gives up at a quarter broken, not half.` }));
    texts.append(...away.map(({ label, go }) => element("button", { className: "back", textContent: label, onclick: go })));
    if (field.flat) texts.querySelector("h1")!.after(element("p", { className: "stays", textContent: BLOCKS[field.flat] }));
    drawing(scenario, attempts.draft, orders, shown, texts, [unfold(null, 0)]);
  }

  /** New orders from a moment of a battle that has been fought. Where there are some already, they lie ready to be changed. */
  function branching(attempt: Attempt, at: number) {
    const shown = recordingOf(attempt);
    const time = Math.min(Math.round(at / shown.step) * shown.step, shown.outcome.time - shown.step);
    if (time <= 0) return back(attempt);
    const now = standing(scenario, attempt, shown, time);
    const earlier = attempt.turns.filter((t) => t.time < time);
    const given = attempt.turns.find((t) => t.time === time);
    const orders = (drawn: Plan) => {
      const fresh = newOrders(now.armies[0].plan, drawn);
      return { plan: attempt.plan, turns: fresh.length ? [...earlier, { time, orders: fresh }] : earlier };
    };
    const texts = heading(`${scenario.title}, ${clock(time)}`, "Give new orders from this moment. Everything before it stays as it was.");
    const leave = element("button", { textContent: "Cancel", onclick: () => watching(attempt, time, true) });
    drawing(now, given ? under(now.armies[0].plan, given) : now.armies[0].plan, orders, shown, texts, [leave], { time, states: shown.frames[Math.round(time / shown.step)] });
  }

  /** To the plan for the whole battle that this attempt was fought with. */
  function back(attempt: Attempt) {
    attempts.draft = attempt.plan;
    attempts.keep();
    planning(attempt.turns.length ? fight({ plan: attempt.plan, turns: [] }) : recordingOf(attempt));
  }

  /** Every attempt, to go to at the moment that is shown now. */
  function unfold(current: Attempt | null, time: number | (() => number)) {
    const now = () => (typeof time === "number" ? time : time());
    return tries(scenario, attempts.all, current, {
      opening,
      recording: recordingOf,
      open: (attempt) => watching(attempt, attempt.seen ? now() : begun(attempt), true),
      compare: (other) => current && comparing(current, other),
    });
  }

  function watching(attempt: Attempt, from = 0, still = false, fast = hurried) {
    clear();
    const light = keepAwake();
    field.look("watch");
    const recording = recordingOf(attempt);
    // who had new orders in the middle follows those from then on
    const asking = createAsking(page, field, scenario, (side, at) => (side === 0 ? attempt.turns.filter((t) => t.time <= at).reduce(under, attempt.plan) : scenario.armies[1].plan));
    clear = () => (light.release(), asking.dispose());
    const end = duration(recording);
    // Until it has been seen, a battle's line runs to the evening, or its length would tell how soon it is over.
    const { seen } = attempt, whole = seen ? end : Math.max(end, scenario.goal?.until ?? RULES.evening);
    let time = Math.min(from, end - recording.step);
    let asks = false;
    let leads: (() => Onward[]) | undefined;
    if (recording.outcome.winner === 0 && next) void next(attempt.plan, !!attempt.turns.length).then((ways) => (leads = ways));
    else leads = () => [];
    let paused = false;
    let dragged = false;
    const line = element("input", {
      type: "range", min: "0", max: String(whole), step: "0.1", value: "0",
      oninput: () => (time = Math.min(end, Number(line.value))),
      onpointerdown: () => (dragged = true),
      onpointerup: () => (dragged = false),
      onpointercancel: () => (dragged = false),
    });
    line.setAttribute("aria-label", "Time");
    const marks = recording.happenings.filter((h) => seen && h.kind === "break").map((h) => {
      const { side } = scenario.units[h.unit], name = nameOf(scenario, h.unit);
      const mark = element("button", { className: `mark side-${side}`, title: `Some of ${name} broke`, onclick: () => (time = Math.max(0, h.time - 4)) });
      mark.setAttribute("aria-label", `See ${name} break`);
      mark.style.left = `${(h.time / end) * 100}%`;
      return mark;
    });
    const shows = element("span", { className: "clock" });
    const pause = element("button", { className: "pause", onclick: () => stop(!paused) });
    const stop = (on: boolean) => {
      paused = on;
      light.keep(!on);
      pause.textContent = on ? "Play" : "Pause";
    };
    stop(still);
    const speed = element("button", { onclick: () => hurry((hurried = !fast)) });
    const hurry = (on: boolean) => {
      fast = on;
      speed.className = on ? "slower" : "faster";
      speed.textContent = on ? "Slower" : "Faster";
      speed.title = `Key ${on ? 1 : 2}`;
    };
    hurry(fast);
    pause.title = "Space";
    const result = element("button", { className: "result", title: "Enter", onclick: () => (asks = result.disabled = true) }, element("span", { textContent: "See the " }), new Text("result"));
    const ways: HTMLElement[] = [result, element("button", { textContent: "Change the plan", onclick: () => back(attempt) })];
    if (seen) ways.unshift(unfold(attempt, () => time), ...(rules.file ? [] : [element("button", { textContent: "New orders from here", onclick: () => branching(attempt, time) })]));
    page.replaceChildren(heading(scenario.title, ""), bar(pause, speed, shows, element("div", { className: "line" }, ...marks, line), ...ways));
    page.lastElementChild!.before(asking.words);
    tick = (seconds) => {
      if (!paused && !dragged) time = Math.min(end, time + seconds * field.pace() * (fast ? HURRY : 1));
      line.value = String(time);
      shows.textContent = clock(time);
      field.show(recording, time, fast ? HURRY : 1);
      asking.show(moment(recording, time), time, paused);
      if (leads && (asks || (time >= end && !dragged))) ending(attempt, leads);
    };
  }

  function ending(attempt: Attempt, leads: () => Onward[]) {
    clear();
    const recording = recordingOf(attempt);
    if (!attempt.seen) {
      attempt.seen = true;
      attempts.keep();
    }
    if (recording.outcome.winner === 0) win(name, !attempt.turns.length && isOwn(attempt.plan) ? "given" : "drawn");
    const at = attempts.all.indexOf(attempt);
    // The first try came from no other, so it is laid beside the newest.
    const from = attempts.all[stem(attempts.all, at)?.from ?? -1];
    const last = from?.seen ? from : attempts.all.findLast((a) => a !== attempt && a.seen);
    page.replaceChildren();
    const shown = createEnding(page, field, scenario, recording, {
      plan: () => back(attempt),
      // a moment is looked at closely, whatever the hurry was
      watch: (time) => watching(attempt, time, false, false),
      slide: (y) => (find("field").style.transform = y ? `translateY(${y}px)` : ""),
      // Rules of an older day may know nothing of new orders.
      ...(!rules.file && { branch: (time: number) => branching(attempt, time) }),
      ...(last && { compare: () => comparing(attempt, last) }),
      ...(!note && { lesson: lesson(attempt, recording) }),
      onward: [
        ...leads(),
        // They speak of a plan alone, and with new orders in the middle it was another battle.
        ...(attempt.turns.length ? [] : seal ? [{ label: seal.label, go: () => seal.go(attempt.plan) }] : onward?.(attempt.plan, recording) ?? []),
      ],
      note: note ? (attempt.turns.length ? undefined : note(attempt.plan, recording)) : [measured(attempt, recording), stake?.(recording, !!attempt.turns.length)].filter(Boolean).join(" "),
    });
    clear = () => shown.dispose();
    tick = shown.tick;
  }

  function comparing(one: Attempt, two: Attempt) {
    clear();
    page.replaceChildren();
    const side = (attempt: Attempt) => ({ attempt, recording: recordingOf(attempt), name: called(scenario, attempts.all, attempts.all.indexOf(attempt), opening) });
    const shown = compare(page, field, scenario, [side(one), side(two)], (attempt, time) => watching(attempt, time, true));
    clear = () => shown.dispose();
    tick = shown.tick;
  }

  const recording = await first;
  // what the ending compares with is ready long before it
  if (isOwn(attempts.draft)) own = recording;
  else void foretell({ plan: owned, turns: [] }).then((made) => (own ??= made));
  if (begin) {
    const attempt = attempts.fight(attempts.draft, []);
    known.set(attempt, recording);
    watching(attempt);
  } else planning(recording);
  tick(0);
  await field.shown?.();
  return {
    tick: (seconds) => tick(seconds),
    sound: (on) => field.sound(on),
    dispose() {
      clear();
      beside.terminate();
      page.replaceChildren();
      field.dispose();
    },
  };
}
