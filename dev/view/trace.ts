// Runs the camera and the words over a whole battle without drawing it: `node dev/view/trace.ts [battle] [plan]`.
// Prints how long the film is, what is told and when, and where the camera is.
import { battles } from "../../src/battles/all.ts";
import { simulate } from "../../src/rules/simulate.ts";
import { Camera, DOWN, FASTEST, speedAt } from "../../src/view/camera.ts";
import { Chronicle } from "../../src/view/chronicle.ts";
import { Director } from "../../src/view/director.ts";
import { Muster } from "../../src/view/muster.ts";
import { tidings } from "../../src/view/tidings.ts";

const [name = "cannae", number] = process.argv.slice(2), scenario = battles.find((b) => b.id === name)!;
const plan = number ? (await import(`../../src/battles/${name}.plans.ts`)).trials[Number(number)].plan : scenario.armies[0].plan, course = simulate(scenario, [plan, scenario.armies[1].plan]);
const muster = new Muster(scenario, { id: scenario.id, starts: 0, longest: 60, ground: { size: [0, 0] } }, { cell: 1, cols: 1, rows: 1, height: [0] }), w = scenario.ground.width * scenario.scale, h = scenario.ground.height * scenario.scale;
const camera = new Camera({ x: 0, y: 0, lift: 0, distance: 1500, heading: 0, pitch: DOWN }, () => 0, { x: w * 0.6, y: h * 0.6, far: Math.max(w, h) * 4 });
muster.watch(course, 0, false);
const started = performance.now(), told = new Chronicle(scenario, course, muster), news = tidings(scenario, course, told), director = new Director(told, camera), made = performance.now() - started;
director.know(news);
director.sees = (x, y) => Math.hypot(x - camera.now.x, y - camera.now.y) < camera.now.distance * 0.35;
director.take();
console.log(`read in ${Math.round(made)} ms, ${told.units.length} battle seconds, ${news.length} pieces of news`);
const FPS = 15, end = told.units.length - 1, close = [0, 0, 0, 0];
let second = 0, film = 0, last = "", most = 0, waits = 0;
for (; second < end; film += 1 / FPS) {
  muster.watch(course, second * 10, false);
  while (!muster.around(second * 10)) await new Promise((r) => (waits++, setTimeout(r, 1)));
  const began = performance.now();
  director.update(1 / FPS, second);
  most = Math.max(most, performance.now() - began);
  const speed = Math.min(FASTEST, director.speed(speedAt(camera.now.distance))), then = second, { distance, x, y } = camera.now;
  close[distance < 40 ? 0 : distance < 200 ? 1 : distance < 900 ? 2 : 3]++;
  second = Math.min(end, second + speed / FPS);
  for (const n of news) if (n.tick > then * 10 && n.tick <= second * 10) console.log(`${film.toFixed(0).padStart(4)} s  ${then.toFixed(0).padStart(5)}  * ${n.weight} ${n.title}`);
  if (director.about !== last) console.log(`${film.toFixed(0).padStart(4)} s  ${then.toFixed(0).padStart(5)}  ${speed.toFixed(1)}x  ${distance.toFixed(0)} m at ${x.toFixed(0)},${y.toFixed(0)}  ${(last = director.about)}`);
}
console.log(`the film takes ${(film / 60).toFixed(1)} min; under 40 m, 200 m, 900 m and above: ${close.map((n) => `${Math.round((n / film / FPS) * 100)}%`).join(", ")}; slowest look ${most.toFixed(0)} ms`);
process.exit();
