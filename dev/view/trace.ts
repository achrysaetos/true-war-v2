// Runs the camera and the words over a whole battle without drawing it: `node dev/view/trace.ts [battle] [plan]`.
// Prints how long the film is, what happens (*) and when it is told (>), and where the camera is.
// ELSEWHERE marks news told over a picture of something else, NEVER news that is not told, and "idle" the seconds of a near shot in which nobody fights there though others fight.
import { every } from "../../src/battles/all.ts";
import { simulate } from "../../src/rules/simulate.ts";
import { Camera, DOWN, speedAt } from "../../src/view/camera.ts";
import { Captions } from "../../src/view/captions.ts";
import { Chronicle } from "../../src/view/chronicle.ts";
import { Director } from "../../src/view/director.ts";
import type { BattleStage } from "../../src/view/stage.ts";
import { Muster } from "../../src/view/muster.ts";
import { tidings } from "../../src/view/tidings.ts";

const [name = "cannae", number] = process.argv.slice(2), scenario = every.find((b) => b.id === name)!;
const plan = number ? (await import(`../../src/battles/${name}.plans.ts`)).trials[Number(number)].plan : scenario.armies[0].plan, course = simulate(scenario, [plan, scenario.armies[1].plan]);
const muster = new Muster(scenario, { id: scenario.id, starts: 0, longest: 60, ground: { size: [0, 0] } }, { cell: 1, cols: 1, rows: 1, height: [0] }), w = scenario.ground.width * scenario.scale, h = scenario.ground.height * scenario.scale;
const camera = new Camera({ x: 0, y: 0, lift: 0, distance: 1500, heading: 0, pitch: DOWN }, () => 0, { x: w * 0.5, y: h * 0.5, far: Math.max(w, h) * 2.2 });
muster.watch(course, 0, false);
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
const FPS = 15, end = told.units.length - 1, close = [0, 0, 0, 0];
let second = 0, film = 0, last = "", put = { x: 0, y: 0, distance: 0 }, most = 0, waits = 0, idle = 0, idled = 0;
for (; second < end; film += 1 / FPS) {
  muster.watch(course, second * 10, false);
  while (!muster.around(second * 10)) await new Promise((r) => (waits++, setTimeout(r, 1)));
  const began = performance.now();
  director.update(1 / FPS, second);
  most = Math.max(most, performance.now() - began);
  const speed = director.speed(speedAt(camera.now.distance)), then = second, { distance, x, y } = camera.now;
  close[distance < 40 ? 0 : distance < 200 ? 1 : distance < 900 ? 2 : 3]++;
  second = Math.min(end, second + speed / FPS);
  for (const n of news) if (n.tick > then * 10 && n.tick <= second * 10) console.log(`${film.toFixed(0).padStart(4)} s  ${then.toFixed(0).padStart(5)}  * ${n.weight} ${n.title}`);
  const said = line.textContent;
  words.draw(second, 1 / FPS, blind, director);
  if (line.textContent !== said) {
    const n = news.find((o) => o.title === line.textContent && !spoken.has(o.title))!;
    spoken.add(n.title);
    console.log(`${film.toFixed(0).padStart(4)} s  ${then.toFixed(0).padStart(5)}  > ${n.title}${n.spare || director.holds(n) || n.weight >= 1 ? "" : "  ELSEWHERE"}`);
  }
  if (distance < 400 && heat(second, x, y, Math.max(30, distance * 0.6)) < 3 && heat(second, x, y, 1e5) > 60) (idle += 1 / FPS), (idled += 1 / FPS);
  if (director.about !== last && idle > 3) console.log(`                    idle for ${idle.toFixed(0)} s`);
  if (director.about !== last) idle = 0;
  // a picture that wanders off with the men it follows is said once more
  if (director.about !== last || Math.hypot(x - put.x, y - put.y) > Math.max(100, put.distance)) put = { x, y, distance }, console.log(`${film.toFixed(0).padStart(4)} s  ${then.toFixed(0).padStart(5)}  ${speed.toFixed(1)}x  ${distance.toFixed(0)} m at ${x.toFixed(0)},${y.toFixed(0)}  ${(last = director.about)}`);
}
for (const n of news) if (n.weight >= 0.8 && !spoken.has(n.title)) console.log(`NEVER ${n.title}`);
console.log(`idle for ${idled.toFixed(0)} s; the film takes ${(film / 60).toFixed(1)} min; under 40 m, 200 m, 900 m and above: ${close.map((n) => `${Math.round((n / film / FPS) * 100)}%`).join(", ")}; slowest look ${most.toFixed(0)} ms`);
process.exit();
