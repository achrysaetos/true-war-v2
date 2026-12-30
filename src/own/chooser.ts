import "./chooser.css";
import type { Leaf } from "../atlas/atlas.ts";
import { h } from "../atlas/dom.ts";
import { keep, kept } from "./kept.ts";
import { menOf } from "./line-up.ts";
import { bodiesOf, type Host, hostOf, MOST, type Own } from "./own.ts";
import { KIND } from "../shared/called.ts";
import { SOLDIERS, titled } from "./soldiers.ts";
import { ARMIES, GROUNDS, type Levy, TROOPS, worth } from "./stock.ts";

const count = (n: number) => n.toLocaleString("en-US");
/** Armies of two battles may share a name and a general. */
const titleOf = ({ name, general, year }: Levy) => `${name} under ${general}, ${year}`;
/** How these soldiers fight, unless their name says it. */
const arms = (people: string) => {
  const { kind, people: soldier } = TROOPS.get(people)!, { name } = SOLDIERS[soldier];
  return /cavalry|horse|archers|hoplites|skirmishers/.test(name) ? "" : (KIND[kind] ?? "");
};
/** Which of the two is the stronger, by what armies are raised by. */
function balance(hosts: Own["hosts"]): string {
  const [us, them] = hosts.map(({ bodies }) => bodies.reduce((n, [p, many]) => n + many * worth(TROOPS.get(p)!.people), 0)), more = Math.max(us, them) / Math.min(us, them);
  return more < 1.25 ? "The two armies are about equally strong." : `${us > them ? "Your army" : "The army against you"} is ${more < 1.5 ? "somewhat" : more < 2.2 ? "much" : "far"} stronger.`;
}
const to = (address: string) => () => (location.hash = address);

/** Where a battle of the player's own is put together: a field, and two armies of whoever fights in this game. */
export function chooser(turn: (id: string) => void): Leaf {
  const el = h("div", { class: "own" });
  /** An enemy placed by hand stands only as long as his own men and the field stay as they are. */
  const change = ({ ground, hosts, enemy }: Own) => {
    const before = kept(), stays = enemy && ground === before.ground && hosts[1] === before.hosts[1];
    keep({ ground, hosts, ...(stays && { enemy }) });
    write();
  };
  const pick = (ground: string) => {
    if (!GROUNDS.has(ground) || ground === kept().ground) return;
    turn(ground);
    change({ ...kept(), ground });
  };

  const army = (side: 0 | 1) => {
    const own = kept(), field = GROUNDS.get(own.ground)!, host = own.hosts[side], many = bodiesOf(host);
    const set = (next: Host) => change({ ...own, hosts: side ? [own.hosts[0], next] : [next, own.hosts[1]] });
    const lead = h("select", { "aria-label": side ? "The army against you" : "Your army", onchange: () => set(hostOf(lead.value)) },
      ...[...ARMIES.values()].map((levy) => h("option", { value: levy.id, selected: levy.id === host.army }, titleOf(levy))));
    const more = (people: string, by: number) => {
      const bodies = host.bodies.some(([p]) => p === people) ? host.bodies : [...host.bodies, [people, 0] as [string, number]];
      set({ ...host, bodies: bodies.map(([p, n]): [string, number] => [p, p === people ? n + by : n]).filter(([, n]) => n > 0) });
      // The row is written anew. The keyboard stays on the button it pressed.
      el.querySelector<HTMLElement>(`[data-step="${side}${people}${by}"]`)?.focus();
    };
    const step = (people: string, by: number, words: string, off: boolean) =>
      h("button", { "aria-label": `${words} ${SOLDIERS[TROOPS.get(people)!.people].name}`, "data-step": `${side}${people}${by}`, disabled: off, onclick: () => more(people, by) }, by > 0 ? "+" : "−");
    // Under the first army they fought in, since soldiers of two battles may share a name.
    const listed = new Set(host.bodies.map(([p]) => p));
    const others = [...ARMIES.values()].map((levy) => ({ label: titleOf(levy), sorts: levy.bodies.filter(([p]) => !listed.has(p) && listed.add(p)) })).filter(({ sorts }) => sorts.length);
    const add = h("select", { class: "add", "aria-label": "Add other soldiers", disabled: many >= MOST, onchange: () => more(add.value, 1) },
      h("option", { value: "" }, "Add other soldiers"), ...others.map(({ label, sorts }) => h("optgroup", { label }, ...sorts.map(([people]) => h("option", { value: people }, titled(SOLDIERS[people].name), arms(people) && `, ${arms(people)}`)))));
    return h("section", {},
      h("h3", {}, side ? "Against you" : "You lead"), lead,
      h("ul", {}, ...host.bodies.map(([people, n]) => h("li", {},
        h("span", {}, titled(SOLDIERS[TROOPS.get(people)!.people].name), h("small", {}, `${count(n * menOf(people, field))} ${arms(people)}`)),
        step(people, -1, "Fewer", many === 1), h("b", {}, String(n)), step(people, 1, "More", many >= MOST)))),
      add,
      h("p", { class: "sum" }, `${count(host.bodies.reduce((n, [p, k]) => n + k * menOf(p, field), 0))} soldiers in ${many} ${many === 1 ? "unit" : "units"}${many >= MOST ? ", as many as can be led" : ""}`));
  };

  function write() {
    const { ground, hosts, enemy } = kept();
    el.replaceChildren(
      h("header", {}, h("h2", {}, "A battle of your own"), h("button", { class: "across", onclick: to("") }, "Back to the atlas")),
      h("p", {}, "Choose a field and two armies. The other general makes a plan of his own."),
      h("div", { class: "fields", role: "group", "aria-label": "Field" }, ...[...GROUNDS].map(([id, { battle }]) => h("button", { "aria-pressed": id === ground, onclick: () => pick(id) }, battle.title))),
      h("div", { class: "hosts" }, army(0), army(1)),
      h("div", { class: "ways" }, h("p", { class: "sum", role: "status" }, balance(hosts)), h("button", { class: "main", onclick: to("own/battle") }, "Draw up my army"),
        h("div", { class: "aside" }, h("button", { class: "across", onclick: to("own/enemy") }, enemy ? "Change where the enemy stands" : "Place the enemy first"), h("button", { class: "across", onclick: to("friend/own") }, "Play it against a friend"))),
    );
  }
  write();
  turn(kept().ground);
  return { el, places: [...GROUNDS.keys()], pick };
}
