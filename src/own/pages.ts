import { type Page, openBattle } from "../app/battle.ts";
import { bar, element, find, heading } from "../app/dom.ts";
import { ownBattle } from "../friends/desk.ts";
import { createPlanner } from "../plan/planner.ts";
import { simulate } from "../rules/simulate.ts";
import { led } from "../shared/led.ts";
import type { Plan, Scenario } from "../shared/types.ts";
import { createField } from "../view/field.ts";
import { inksOf } from "../view/inks.ts";
import { keep, kept } from "./kept.ts";
import { raise } from "./raise.ts";

const to = (address: string) => (location.hash = address);

/** Fights the battle as it was put together. */
export async function battleOwn(): Promise<Page> {
  const general = new Worker(new URL("./general.worker.ts", import.meta.url), { type: "module" });
  try {
    const drawn = await new Promise<Scenario>((done, fail) => {
      general.onmessage = ({ data }) => done(data);
      general.onerror = fail;
      general.postMessage(kept());
    });
    const { scenario, send } = ownBattle(kept(), drawn);
    return await openBattle({ scenario, keep: "own", opening: "the plain advance", back: [{ label: "Change the armies", go: () => to("own") }], onward: (plan, recording) => [...send(plan, recording), { label: "Change the armies", go: () => to("own") }] });
  } finally {
    general.terminate();
  }
}

/** Lets the player place the enemy by the same drags as his own army, from the enemy's side of the field. */
export async function placeEnemy(): Promise<Page> {
  const own = kept(), scenario = led(raise(own).scenario, 1), field = await createField(find("field"), scenario), page = find("page");
  for (const [i, ink] of inksOf(scenario).entries()) document.body.style.setProperty(["--ours", "--theirs"][i], ink);
  const first = led(raise({ ...own, enemy: [] }).scenario, 1).armies[0].plan;
  const start = scenario.armies[0].plan.map((o) => own.enemy?.find((e) => e.unit === o.unit) ?? o);
  const fight = (plan: Plan) => simulate({ ...scenario, goal: { holds: 1, until: 60 } }, [plan, scenario.armies[1].plan]);
  let recording = fight(start);
  field.look("plan");
  const planner = createPlanner(find("plan"), field, { ...scenario, armies: [{ ...scenario.armies[0], plan: first }, scenario.armies[1]] }, start, (plan) => {
    const enemy = plan.filter((o) => JSON.stringify(o) !== JSON.stringify(first.find((f) => f.unit === o.unit)));
    keep({ ground: own.ground, hosts: own.hosts, ...(enemy.length && { enemy }) });
    planner.preview((recording = fight(plan)));
  }, undefined, true);
  planner.preview(recording);
  const { name, general } = scenario.armies[0];
  const head = heading(`Place ${name}`, `This is the army you will fight. Put it where you like. Whoever you draw a march for will follow it, and ${general} decides about the rest.`);
  head.append(element("button", { className: "back", textContent: "Change the armies", onclick: () => to("own") }));
  page.replaceChildren(head, bar(element("button", { className: "main", textContent: "Now my own army", onclick: () => to("own/battle") })));
  return {
    tick: () => field.show(recording, 0),
    sound: (on) => field.sound(on),
    dispose() {
      planner.dispose();
      page.replaceChildren();
      field.dispose();
    },
  };
}
