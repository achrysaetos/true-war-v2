import { type Match, openBattle, type Page } from "../app/battle.ts";
import { element } from "../app/dom.ts";
import type { Onward } from "../end/ending.ts";
import type { Plan, Recording, Scenario, Side } from "../shared/types.ts";
import { inksOf } from "../view/inks.ts";
import { kept as keptOwn } from "../own/kept.ts";
import { find } from "./envelope.ts";
import type { Recipe } from "./fields.ts";
import { type Answered, drop, keepAnswer, keepSealed, kept, type Kept, lasting, type Secret } from "./kept.ts";
import { type Answer, type Dare, type Duel, newKey, type Sealed } from "./letters.ts";
import { type Battle, battleOf, better, between, fought, nameOf, posted, receive, type Result, resultOf, type Rules, rulesOf, TODAY } from "./post.ts";
import { button, row, sending, sheet, signature, small, wax } from "./sheet.ts";

const other = (side: Side) => (1 - side) as Side;
const men = (n: number) => (n ? `about ${n.toLocaleString("en")} men` : "nobody");
/** How a battle went, as a sentence goes on after the name of whoever led. */
const went = ({ won, lost }: Result) => `${won > 0 ? "won" : won ? "lost" : "neither won nor lost"}. That cost ${men(lost[0])}, and the enemy ${men(lost[1])}`;
/** The same in a few words. */
const mark = ({ won, lost: [own, foe] }: Result) => `${won > 0 ? "victory" : won ? "defeat" : "no victor"}, ${own.toLocaleString("en")} men lost against ${foe.toLocaleString("en")}`;
const aged = (rules: Rules) => (rules === TODAY ? [] : [small("The game has changed since this was written. This battle keeps to the older rules, so that you both see the same one.")]);

/** What there is to know of a battle that somebody put together. */
const told = ({ recipe, armies: [one, two] }: Battle, who: string) =>
  recipe ? [`${who} put this battle together: ${one.strength.toLocaleString("en")} soldiers of ${one.name} against ${two.strength.toLocaleString("en")} of ${two.name}.`] : [];

/** A page of the game on which one thing gives way to the next: letters, plans and battles. */
class Stage {
  private now: Page | null = null;
  private loud = false;
  private closed = false;

  /** Everything that is opened here, as one page. */
  readonly page: Page = {
    tick: (seconds) => this.now?.tick(seconds),
    sound: (on) => {
      this.loud = on;
      this.now?.sound(on);
    },
    dispose: () => {
      this.closed = true;
      this.now?.dispose();
    },
  };

  lay(paper: HTMLElement) {
    this.now?.dispose();
    document.body.querySelector(".corner")!.before(paper);
    this.now = { tick() {}, sound() {}, dispose: () => paper.remove() };
  }

  /** The sheet stays until the battle can be seen. */
  async fight(match: Match) {
    const before = this.now;
    this.now = null;
    try {
      const page = await openBattle(match);
      before?.dispose();
      if (this.closed) return page.dispose();
      this.now = page;
      page.sound(this.loud);
    } catch (why) {
      console.error(why);
      before?.dispose();
      this.lay(sheet("The battlefield could not be drawn", ["Reload the page to try again."]));
    }
  }
}

/** The way from an ending to a friend: a battle just fought, for him to do better. */
export function challenge(rules: Rules, battle: Battle, side: Side, label = "Challenge a friend", foe?: Plan): NonNullable<Match["onward"]> {
  return (plan: Plan, recording: Recording): Onward[] => [{ label, go: () => dareSheet(rules, battle, side, plan, resultOf(rules.led(battle, side), recording), foe) }];
}

function dareSheet(rules: Rules, battle: Battle, side: Side, plan: Plan, result: Result, foe?: Plan) {
  const army = battle.armies[side].name;
  const make = () => {
    const from = kept().name;
    const dare: Dare = { kind: "dare", battle: nameOf(battle), side, from, plan, ...(foe && { foe }) };
    return posted(dare, rules, `${from || "A friend"} dares you to do better at ${battle.title}.`);
  };
  const paper = sheet(
    "Who can do better?",
    [`You led ${army} at ${battle.title} and ${went(result)}.`, "Your friend leads the same army against the same enemy, and can watch your battle first."],
    signature(),
    sending("Copy the link", make, "Send it to your friend."),
    row(button("Back to the battle", () => close())),
  );
  const leave = new AbortController();
  const close = () => (leave.abort(), paper.remove());
  addEventListener("hashchange", close, { signal: leave.signal });
  document.body.querySelector(".corner")!.before(paper);
}

/**
 * A battle of the player's own, once the enemy general has his plan. It gets the plans that a letter can carry, and the way
 * from its ending to a friend.
 */
export function ownBattle({ ground, hosts }: Recipe, drawn: Scenario): Pick<Match, "scenario"> & { send: NonNullable<Match["onward"]> } {
  const battle = battleOf(TODAY, { ground, hosts })!;
  const [own] = battle.armies;
  const plan = TODAY.plain(drawn.armies[1].plan, battle, 1);
  return { scenario: { ...drawn, armies: [{ ...drawn.armies[0], plan: own.plan }, { ...drawn.armies[1], plan }] }, send: challenge(TODAY, battle, 0, undefined, plan) };
}

/** Seals a plan for one side of a battle. */
export async function against(battle: Battle, side: Side): Promise<Page> {
  const stage = new Stage();
  await plan(stage, battle, side);
  return stage.page;
}

/** Seals a plan for the battle this player last put together. */
export async function againstOwn(): Promise<Page> {
  const { ground, hosts } = keptOwn();
  return against(battleOf(TODAY, { ground, hosts })!, 0);
}

/** The first page of playing with others: who leads whom, and a place for what a friend sent. */
export async function friends(): Promise<Page> {
  const stage = new Stage();
  home(stage);
  return stage.page;
}

function home(stage: Stage) {
  const list = element("ul", { className: "battles" }, ...TODAY.battles.map((b) => {
    const take = (side: Side) => {
      const { name } = b.armies[side];
      return element("button", { textContent: name, ariaLabel: `Lead ${name}`, onclick: () => plan(stage, b, side) });
    };
    return element("li", {}, element("b", { textContent: b.title }), take(0), take(1));
  }));
  const box = element("textarea", { rows: 2, placeholder: "Paste the message or link here", id: "came" });
  const said = element("p", { className: "said", role: "status" });
  box.oninput = () => {
    const word = find(box.value);
    if (word) void open(stage, word);
    else said.textContent = box.value.trim() ? "There is no link or message from the game in this, or a part of it is missing. Copy all of what your friend sent, to the last character." : "";
  };
  const { sealed: seals, answers } = kept();
  /** Under a heading, battles this browser knows of, each with the way back to it. */
  const known = <T extends Kept>(heading: string, all: T[], label: string, whom: (one: T) => string, go: (one: T, rules: Rules, battle: Battle) => void) => {
    const shown = all.flatMap((one) => { const battle = battleOf(TODAY, one.battle); return battle ? [{ one, battle }] : []; }).slice(0, 5);
    return shown.length ? [element("h2", { textContent: heading }), element("ul", {}, ...shown.map(({ one, battle: { title, armies } }) =>
      element("li", {}, element("b", { textContent: `${title}, your ${armies[one.side].name}${whom(one) && ` against ${whom(one)}`}` }), button(label, () => void again(stage, one, go)))))] : [];
  };
  stage.lay(
    sheet(
      "Play against a friend",
      ["You each plan one army, and neither sees the other's plan. Once both are sealed, you watch the same battle."],
      ...known("Waiting for an answer", seals.filter((s) => !s.answer), "Show the link", () => "", (s, rules, battle) => sealed(stage, rules, battle, s)),
      ...known("Waiting for the link to the battle", answers.filter((a) => !a.theirs), "Show your answer", (a) => a.to, (a, rules, battle) => answered(stage, rules, battle, a)),
      element("h2", {}, element("label", { htmlFor: "came", textContent: "Did a friend send you something?" })),
      box, said,
      element("h2", { textContent: "Or choose the army you want to lead" }), list,
      row(button("Fight over a battle of your own", () => (location.hash = "own"))),
      ...known("Battles you have opened", seals.filter((s) => s.answer), "See it again", (s) => s.answer!.from, (s, rules, battle) => settle(stage, rules, battle, s, s.answer!)),
      ...known("Battles your friends have opened", answers.filter((a) => a.theirs), "See it again", (a) => a.theirs!.from, (a, rules, battle) => meet(stage, rules, battle, a.side, a.plan, a.theirs!.plan, a.theirs!.from || "Your friend")),
    ),
  );
}

const again = async <T extends Kept>(stage: Stage, one: T, go: (one: T, rules: Rules, battle: Battle) => void) => {
  const rules = await rulesOf(one.rules);
  rules ? go(one, rules, battleOf(rules, one.battle)!) : gone(stage);
};
const gone = (stage: Stage) => stage.lay(sheet("This was written in an earlier version", ["The game has changed since, and this page no longer has the older rules. Ask for a new link, or start a new battle yourself."], row(button("Play against a friend", () => home(stage), "main"))));

/** Planning against somebody whose plan is hidden. The map shows what history had the enemy do. */
function blind(rules: Rules, battle: Battle, side: Side, whose: string, label: string, go: (plan: Plan) => void): Match {
  const scenario = between(rules, battle, side);
  const [own, foe] = scenario.armies;
  const story = `${whose} leads ${foe.name}, and you can't see that plan. The map shows ${battle.recipe ? "a plain advance" : `what ${foe.general} did in history`}, which may be nothing like it.`;
  const note = () => `Only a trial, against ${battle.recipe ? "a plain advance" : `what ${foe.general} did in history`}. ${whose} may do something else.`;
  return { scenario: { ...scenario, armies: [{ ...own, story }, foe] }, rules, keep: `friend-${battle.id}-${side}`, ...(battle.recipe && { opening: "the plain advance" }), note, seal: { label, go } };
}

function plan(stage: Stage, battle: Battle, side: Side) {
  return stage.fight(blind(TODAY, battle, side, "Your friend", "Seal this plan", async (drawn) => {
    const secret = { battle: nameOf(battle), side, plan: drawn, key: newKey() };
    const mine: Secret = { ...secret, rules: TODAY.name, seal: await TODAY.sealOf(TODAY.name, secret) };
    keepSealed(mine);
    sealed(stage, TODAY, battle, mine, () => plan(stage, battle, side));
  }));
}

/** A way to take back a plan that has just been sealed. It goes as soon as anybody else may know of the seal. */
function regret(seal: string, change?: () => void) {
  const way = button("Change the plan", () => (drop(seal), change?.()));
  way.hidden = !change;
  return way;
}

function sealed(stage: Stage, rules: Rules, battle: Battle, mine: Secret, change?: () => void) {
  const back = regret(mine.seal, change);
  const foe = battle.armies[other(mine.side)].name;
  const make = () => {
    back.hidden = true;
    const from = kept().name;
    const letter: Sealed = { kind: "seal", battle: nameOf(battle), side: mine.side, seal: mine.seal, from };
    return posted(letter, rules, `${from || "A friend"} has sealed a plan for ${battle.title}.`);
  };
  const pass = () => stage.lay(sheet(`Now ${foe}`, [`Give this screen to whoever leads ${foe}. The plan of ${battle.armies[mine.side].name} stays hidden until both are sealed.`], row(button(`I lead ${foe}`, () => reply(stage, rules, battle, mine.side, mine.seal, "The other player"), "main"))));
  const paper = sheet(
    "Your plan is sealed",
    [`Send this link to whoever leads ${foe}. It gives nothing of your plan away, but it fixes it: once you have copied the link, you can't change the plan any more.`, `Your friend sends a link back. Open it ${lasting ? "in this browser" : "in this tab, and don't close it: this browser forgets everything once a page is closed"}, and both plans are opened together.`],
    signature(),
    sending("Copy the link", make, "Send it to your friend."),
    row(button("Or hand over this screen", pass), back),
  );
  paper.querySelector("article")!.prepend(wax(inksOf(battle)[mine.side]));
  stage.lay(paper);
}

/** Answers a sealed plan of the other side. */
function reply(stage: Stage, rules: Rules, battle: Battle, theirs: Side, seal: string, from: string) {
  const side = other(theirs);
  void stage.fight(blind(rules, battle, side, from || "Your friend", "Seal my answer", (drawn) => {
    const here = kept().sealed.find((s) => s.seal === seal);
    if (here) return settle(stage, rules, battle, here, { from: "", plan: drawn }, true);
    const mine = { rules: rules.name, battle: nameOf(battle), side, seal, plan: drawn, to: from };
    keepAnswer(mine);
    answered(stage, rules, battle, mine, () => reply(stage, rules, battle, theirs, seal, from));
  }));
}

function answered(stage: Stage, rules: Rules, battle: Battle, mine: Answered, change?: () => void) {
  const back = regret(mine.seal, change);
  const them = mine.to || "your friend";
  const make = () => {
    back.hidden = true;
    const from = kept().name;
    const letter: Answer = { kind: "answer", battle: nameOf(battle), side: mine.side, seal: mine.seal, plan: mine.plan, from };
    return posted(letter, rules, `${from || "A friend"} has answered your sealed plan for ${battle.title}.`);
  };
  const paper = sheet(
    "Your plan is sealed too",
    [`Send this link to ${them}. Opening it opens both plans.`, `Then ask ${them} for the link to the battle, and you will see the very same one. Open it in this browser, which checks that the plan is the one that was sealed.`],
    signature(),
    sending("Copy the link", make, `Send it to ${them}.`),
    row(back),
  );
  paper.querySelector("article")!.prepend(wax(inksOf(battle)[mine.side]));
  stage.lay(paper);
}

/** Both plans are known to whoever sealed first. The first answer counts, whatever comes later. `here` when both sit at this screen, and nothing needs sending. */
function settle(stage: Stage, rules: Rules, battle: Battle, mine: Secret, answer: NonNullable<Secret["answer"]>, here = false) {
  const late = mine.answer && JSON.stringify(mine.answer.plan) !== JSON.stringify(answer.plan);
  const { from, plan } = mine.answer ?? answer;
  if (!mine.answer) keepSealed({ ...mine, answer });
  const them = from || (here ? "The other player" : "Your friend");
  const make = () => {
    const [name, words] = [kept().name, `The battle of ${battle.title}: both plans are open.`];
    const letter: Duel = { kind: "duel", battle: nameOf(battle), side: mine.side, key: mine.key, plan: mine.plan, other: plan, from: name, to: from };
    const whole = posted(letter, rules, words);
    // Whoever answered still has that plan, so the link may leave it out.
    const { other: _, ...half } = letter;
    return whole.short ? whole : ((short) => (short.short ? short : whole))(posted(half, rules, words));
  };
  stage.lay(
    sheet(
      "Both plans are open",
      [here ? `${battle.armies[0].name} and ${battle.armies[1].name} each have a plan made without seeing the other's. Neither can be changed any more. You watch from the side of ${battle.armies[mine.side].name}.` : late ? "You have already opened an answer to this plan, and the first one counts." : `${them} has sealed a plan for ${battle.armies[other(mine.side)].name} without seeing yours. Neither can be changed any more.`],
      row(button("Watch the battle", () => meet(stage, rules, battle, mine.side, mine.plan, plan, them, here ? undefined : () => settle(stage, rules, battle, mine, answer)), "main")),
      ...(here ? [] : [element("h2", { textContent: `Let ${from || "your friend"} see it too` }), signature(), sending("Copy the link to the battle", make, `Send it to ${from || "your friend"}.`)]),
      ...aged(rules),
    ),
  );
}

/** The battle of two people's plans, as the one who led this side sees it. */
function meet(stage: Stage, rules: Rules, battle: Battle, side: Side, own: Plan, foe: Plan, them: string, share?: () => void) {
  const scenario = between(rules, battle, side);
  const [one, two] = scenario.armies;
  const met: Scenario = { ...scenario, armies: [one, { ...two, plan: foe }] }, friend = /^(Your friend|The other player)$/.test(them) ? them[0].toLowerCase() + them.slice(1) : them;
  const story = fought(rules, met, own).won > 0 ? `Both plans are open, and yours won. See whether another would have beaten ${friend} with fewer men lost.` : `Both plans are open. Try what would have beaten ${friend}.`;
  void stage.fight({
    scenario: { ...met, armies: [{ ...one, plan: own, story }, met.armies[1]] },
    rules,
    keep: `met-${battle.id}-${side}`,
    opening: "the plan you sealed",
    begin: "watch",
    note: (now) => (JSON.stringify(now) === JSON.stringify(own) ? `${them} led ${two.name}.` : `This is not the plan you sealed. ${them} led ${two.name}.`),
    onward: () => [...(share ? [{ label: `Send it to ${friend}`, go: share }] : []), { label: "Play again", go: () => plan(stage, battleOf(TODAY, nameOf(battle)) ?? battle, side) }],
  });
}

/** Whatever a friend sent. */
export async function came(word: string): Promise<Page> {
  const stage = new Stage();
  await open(stage, word);
  return stage.page;
}

async function open(stage: Stage, word: string) {
  const found = await receive(word);
  if (found === "gone") return gone(stage);
  if (found === "damaged") return stage.lay(sheet("This link is not whole", ["Something is missing from it. Copy all of what your friend sent, to the last character, and open it again."], row(button("Paste it here", () => home(stage), "main"))));
  const { letter, rules } = found;
  const battle = battleOf(rules, letter.battle)!;
  if (letter.kind === "dare") return dared(stage, rules, battle, letter);
  if (letter.kind === "seal") return challenged(stage, rules, battle, letter);
  if (letter.kind === "answer") {
    const mine = kept().sealed.find((s) => s.seal === letter.seal);
    if (mine) return settle(stage, rules, battle, mine, letter);
    const own = kept().answers.find((a) => a.seal === letter.seal);
    if (own) return answered(stage, rules, battle, own);
    return stage.lay(sheet("This answers a plan sealed elsewhere", ["Open the link in the browser where the first plan was sealed. Only there can both plans be opened."]));
  }
  return opened(stage, rules, battle, letter);
}

function dared(stage: Stage, rules: Rules, battle: Battle, { side, plan: theirs, foe, from }: Dare) {
  const base = rules.led(battle, side);
  const [own, enemy] = base.armies;
  const scenario: Scenario = foe ? { ...base, armies: [own, { ...enemy, plan: foe }] } : base;
  const score = fought(rules, scenario, theirs);
  const them = from || "Your friend";
  const same = (now: Plan) => JSON.stringify(now) === JSON.stringify(theirs);
  const send = challenge(rules, battle, side, from ? `Send this to ${from}` : "Send this back", foe);
  const arrows = battle.recipe ? "a plain advance" : `${own.general}'s own plan`;
  const news = foe && !battle.recipe ? ` ${enemy.general} has another plan than he had in history.` : "";
  const story = `${own.story}${news} The arrows are ${arrows}. ${them}'s battle to beat: ${mark(score)}.`;
  const match: Match = {
    scenario: { ...scenario, armies: [{ ...own, story }, scenario.armies[1]] }, rules, news: !!news, keep: `dare-${battle.id}-${side}`,
    note(now, recording) {
      const friend = from || "your friend";
      if (same(now)) return `This is how ${friend} did it. Can you do better?`;
      const by = better(resultOf(scenario, recording), score);
      return `${by > 0 ? `You did better than ${friend}` : by ? `${them} still did better` : `You did exactly as well as ${friend}`} (${mark(score)}).`;
    },
    // Nobody sends back a battle that went worse.
    onward: (now, recording) => (same(now) || better(resultOf(scenario, recording), score) <= 0 ? [] : send(now, recording)),
  };
  stage.lay(
    sheet(
      `${from || "A friend"} dares you at ${battle.title}`,
      [`${them} led ${own.name} and ${went(score)}.`, ...told(battle, them), "The same enemy waits for you, with the same plan. Can you do better?"],
      row(
        button(`Lead ${own.name}`, () => void stage.fight(match), "main"),
        button(from ? `Watch ${from}'s battle` : "Watch that battle", () => void stage.fight({ ...match, begin: "watch", keep: `seen-${battle.id}-${side}`, opening: `${from || "your friend"}'s plan`, scenario: { ...scenario, armies: [{ ...own, plan: theirs, story: `The arrows are ${from || "your friend"}'s plan. Draw a better one.` }, scenario.armies[1]] } })),
      ),
      small("What counts first is who wins, and then how many more men the enemy loses than you."),
      ...aged(rules),
    ),
  );
}

function challenged(stage: Stage, rules: Rules, battle: Battle, { side, seal, from }: Sealed) {
  const mine = kept().sealed.find((s) => s.seal === seal);
  if (mine) return sealed(stage, rules, battle, mine);
  const sent = kept().answers.find((a) => a.seal === seal);
  if (sent) return answered(stage, rules, battle, sent);
  const [theirs, ours] = [battle.armies[side].name, battle.armies[other(side)].name];
  const paper = sheet(
    `${from || "A friend"} has sealed a plan for ${battle.title}`,
    [`It is for ${theirs}, and you lead ${ours}. The plan can't be changed any more, and you can't see it until yours is sealed too.`, ...told(battle, from || "Your friend")],
    row(button(`Lead ${ours}`, () => reply(stage, rules, battle, side, seal, from), "main")),
    ...aged(rules),
  );
  paper.querySelector("article")!.prepend(wax(inksOf(battle)[side]));
  stage.lay(paper);
}

async function opened(stage: Stage, rules: Rules, battle: Battle, letter: Duel) {
  const seal = await rules.sealOf(rules.name, letter);
  const mine = kept().answers.find((a) => a.seal === seal);
  const answer = letter.other ?? mine?.plan;
  if (!answer) return stage.lay(sheet("These plans don't belong together", ["Either you answered in another browser, and have to open the link there, or the plan in it is not the one that was sealed."]));
  if (mine && JSON.stringify(mine.plan) !== JSON.stringify(answer)) return stage.lay(sheet("This is not your plan", [`The plan for ${battle.armies[mine.side].name} in this link is not the one you sent.`]));
  if (mine && !mine.theirs) keepAnswer({ ...mine, theirs: { from: letter.from, plan: letter.plan } });
  const [first, second] = [letter.from || "Your friend", letter.to || "a friend"];
  const [theirs, ours] = [battle.armies[letter.side].name, battle.armies[other(letter.side)].name];
  const watch = mine ? () => meet(stage, rules, battle, mine.side, mine.plan, letter.plan, first) : () => meet(stage, rules, battle, letter.side, letter.plan, answer, letter.to || "Your friend");
  stage.lay(
    sheet(
      "Both plans are open",
      [mine ? `${first} led ${theirs}, and you led ${ours}. The plan is the one that was sealed before you answered.` : `${first} led ${theirs} and ${second} led ${ours}. Each sealed a plan without seeing the other's.`],
      row(button("Watch the battle", watch, "main")),
      ...aged(rules),
    ),
  );
}
