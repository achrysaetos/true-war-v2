// Runs the camera and the words over a whole battle without drawing it: `node dev/view/trace.ts [battle] [plan]`, or battle/army for the other side, as in an address of the game. With --quick the men are left out: a second or two for each battle, but nothing is said of BARE, nor of STARE: without the men the camera chooses other shots.
// Prints how long the film is, what happens (*) and when it is told (>), and where the camera is.
// BARE marks three seconds or more of film with next to nobody near what the camera looks at.
// STARE marks a near shot of twenty-five seconds or more.
// ELSEWHERE marks news told over a picture of something else, NEVER news that is not told, UNTOLD the same of a general's fall or the meeting of the lines, and "idle" the seconds of a near shot in which nobody fights there though others fight.
import { foesOf } from "../../src/app/returns.ts";
import { battles } from "../../src/battles/all.ts";
import { addressOf } from "../../src/shared/led.ts";
import { simulate } from "../../src/rules/simulate.ts";
import { Camera, DOWN, speedAt } from "../../src/view/camera.ts";
import { Captions } from "../../src/view/captions.ts";
import { Chronicle } from "../../src/view/chronicle.ts";
import { Director } from "../../src/view/director.ts";
import type { BattleStage } from "../../src/view/stage.ts";
import { Muster } from "../../src/view/muster.ts";
import { WORDS } from "../../src/view/footage.ts";
import { broke, tidings } from "../../src/view/tidings.ts";

const [address = "cannae", number] = process.argv.slice(2).filter((a) => a !== "--quick"), quick = process.argv.includes("--quick"), [name] = address.split("/"), battle = battles.find((b) => b.id === name)!, side = address.startsWith(addressOf(battle, 1)) ? 1 : 0, { scenario } = foesOf(battle, side)[(Number(address.split("/").at(-1)) || 1) - 1];
const plan = number ? (await import(`../../src/battles/${name}.plans.ts`))[side ? "others" : "trials"][Number(number)].plan : scenario.armies[0].plan, course = simulate(scenario, [plan, scenario.armies[1].plan]);
const muster = new Muster(scenario, { id: scenario.id, starts: 0, longest: 60, ground: { size: [0, 0] } }, { cell: 1, cols: 1, rows: 1, height: [0] }), w = scenario.ground.width * scenario.scale, h = scenario.ground.height * scenario.scale;
const camera = new Camera({ x: 0, y: 0, lift: 0, distance: 1500, heading: 0, pitch: DOWN }, () => 0, { x: w * 0.5, y: h * 0.5, far: Math.max(w, h) * 2.2 });
muster.watch(course, 0);
const started = performance.now(), told = new Chronicle(scenario, course, muster), news = tidings(scenario, course, told), director = new Director(told, camera), made = performance.now() - started;
director.know(news);
// the page of a laptop, over flat ground
const PAGE = [1280, 800] as const;
director.sees = (x, y) => {
  const p = camera.sight(...PAGE)(x, y);
  return !!p && p[0] >= 0 && p[1] >= 0 && p[0] <= PAGE[0] && p[1] <= PAGE[1];
};
director.take();
const line = { textContent: "", style: {}, setAttribute() {}, append() {}, replaceChildren() {} };
Object.assign(globalThis, { document: { createElement: (tag: string) => (tag === "p" ? line : { ...line, style: {} }) } });
const words = new Captions(line as unknown as HTMLElement, ["", ""]), blind = { across: () => 0 } as BattleStage, spoken = new Set<string>();
words.follow(told, news);
/** What is hit and hurt in five seconds within some metres of a place. */
const heat = (at: number, x: number, y: number, reach: number): number => told.fights.slice(Math.max(0, Math.floor(at) - 2), Math.floor(at) + 3).flatMap((s) => s ?? []).reduce((n, c) => n + (Math.min(Math.hypot(c.x - x, c.y - y), Math.hypot(c.source[0] - x, c.source[1] - y)) < reach ? c.blows + 0.25 * c.struck + 1.5 * c.hurt : 0), 0);
console.log(`read in ${Math.round(made)} ms, ${told.units.length} battle seconds, ${news.length} pieces of news`);
/** What a viewer must have seen: who breaks last on the beaten side while it still has most of its men, a general's fall, and the first charge of each body of beasts and chariots. */
const { winner, time: ended } = course.outcome, { scale } = scenario, promised = [
  ...course.happenings.filter((h) => h.kind === "break" && scenario.units[h.unit].side === 1 - (winner ?? 0) && h.time <= ended && broke(course.outcome)).sort((a, b) => b.time - a.time).slice(0, 1).map((h) => ({ at: h.time * scale, unit: h.unit, what: `the last break, of ${scenario.units[h.unit].id},` })),
  ...told.falls.filter((f) => scenario.armies.some((a) => a.general === f.name)).map((f) => ({ at: f.second, unit: f.unit, what: `the fall of ${f.name}` })),
  ...["elephants", "chariots"].flatMap((kind) => [0, 1].flatMap((side) => {
    const first = course.happenings.find((h) => (h.kind === "contact" || h.kind === "charge") && h.foe >= 0 && scenario.units[h.unit].kind === kind && scenario.units[h.unit].side === side);
    return first ? [{ at: first.time * scale, unit: first.unit, what: `the ${kind} of ${scenario.armies[side].name}` }] : [];
  })),
], seen = promised.map(() => 0);
/** Whether next to nobody is in the picture around what the camera looks at: men on the horizon do not count, and beside a man, a beast or an engine that one is enough. */
const bare = (at: number): boolean => {
  const { x, y, distance } = camera.now, words = muster.around(at * 10)!.a.words, f = new Float32Array(words.buffer, words.byteOffset, words.length), beside = distance < 30, reach = beside ? 15 : Math.max(60, distance * 1.5);
  for (let i = 0, n = 0; i < words.length; i += WORDS) if (Math.hypot(f[i] - x, f[i + 1] - y) < reach && director.sees(f[i], f[i + 1]) && ++n > (beside ? 0 : 12)) return false;
  return true;
};
// as often as a screen draws: at 15 pictures a second the camera chose other shots, and news went untold that was told here
const FPS = 60, LOOK = 20, end = told.units.length - 1, close = [0, 0, 0, 0];
let second = 0, film = 0, last = "", put = { x: 0, y: 0, distance: 0 }, most = 0, waits = 0, idle = 0, idled = 0, frame = 0, empty = 0, stare = 0;
for (; second < end; film += 1 / FPS) {
  if (!quick) muster.watch(course, second * 10);
  while (!quick && !muster.around(second * 10)) await new Promise((r) => (waits++, setTimeout(r, 1)));
  const began = performance.now();
  director.update(1 / FPS, second);
  most = Math.max(most, performance.now() - began);
  const speed = director.speed(speedAt(camera.now.distance)), then = second, { distance, x, y } = camera.now;
  close[distance < 40 ? 0 : distance < 200 ? 1 : distance < 900 ? 2 : 3]++;
  second = Math.min(end, second + speed / FPS);
  if (distance < 40) stare += 1 / FPS;
  else {
    if (stare >= 25 && !quick) console.log(`STARE ${stare.toFixed(0)} s until ${film.toFixed(0)} s, ${last}`);
    stare = 0;
  }
  for (const n of news) if (n.tick > then * 10 && n.tick <= second * 10) console.log(`${film.toFixed(0).padStart(4)} s  ${then.toFixed(0).padStart(5)}  * ${n.weight} ${n.title}`);
  const said = line.textContent;
  words.draw(second, 1 / FPS, blind, director);
  if (line.textContent !== said) {
    const n = news.find((o) => o.title === line.textContent)!;
    spoken.add(n.title);
    console.log(`${film.toFixed(0).padStart(4)} s  ${then.toFixed(0).padStart(5)}  > ${n.title}${n.spare || director.holds(n) || n.weight >= 1 ? "" : "  ELSEWHERE"}`);
  }
  if (!quick && frame++ % LOOK === 0) {
    if (bare(then)) empty += LOOK / FPS;
    else {
      if (empty >= 3) console.log(`BARE ${empty.toFixed(0)} s until ${film.toFixed(0)} s, ${last}`);
      empty = 0;
    }
  }
  if (distance < 400 && heat(second, x, y, Math.max(30, distance * 0.6)) < 3 && heat(second, x, y, 1e5) > 60) (idle += 1 / FPS), (idled += 1 / FPS);
  if (director.about !== last && idle > 3) console.log(`                    idle for ${idle.toFixed(0)} s`);
  if (director.about !== last) idle = 0;
  promised.forEach(({ at, unit }, i) => {
    const u = told.units[Math.min(end, Math.floor(second))][unit];
    // near enough to tell that something happens to them
    if (Math.abs(second - at) < 12 && distance < 1500 && [-0.4, -0.2, 0, 0.2, 0.4].some((k) => director.sees(u.x + Math.cos(u.facing) * u.width * k, u.y - Math.sin(u.facing) * u.width * k))) seen[i] += 1 / FPS;
  });
  // a picture that wanders off with the men it follows is said once more
  if (director.about !== last || Math.hypot(x - put.x, y - put.y) > Math.max(100, put.distance)) put = { x, y, distance }, console.log(`${film.toFixed(0).padStart(4)} s  ${then.toFixed(0).padStart(5)}  ${speed.toFixed(1)}x  ${distance.toFixed(0)} m at ${x.toFixed(0)},${y.toFixed(0)}  ${(last = director.about)}`);
}
for (const n of news) if (n.weight >= 0.8 && !spoken.has(n.title)) console.log(`${(n.fell && n.weight >= 0.93) || (n.whole && n.weight > 0.9) ? "UNTOLD" : "NEVER"} ${n.title}`);
promised.forEach(({ at, what }, i) => console.log(`${seen[i] < 2 ? "UNSEEN" : "seen"} ${what} at ${at.toFixed(0)} s, ${seen[i].toFixed(0)} s in the picture`));
console.log(`idle for ${idled.toFixed(0)} s; the film takes ${(film / 60).toFixed(1)} min; under 40 m, 200 m, 900 m and above: ${close.map((n) => `${Math.round((n / film / FPS) * 100)}%`).join(", ")}; slowest look ${most.toFixed(0)} ms`);
process.exit();
