// Runs the camera and the words over a whole battle without drawing it: `node dev/view/trace.ts [battle] [plan]`, or battle/army for the other side, as in an address of the game. With --quick the men are left out: a second or two for each battle, but nothing is said of BARE, nor of STARE: without the men the camera chooses other shots.
// Prints how long the film is, what happens (*) and when it is told (>), and where the camera is.
// BARE marks three seconds or more of film with next to nobody near what the camera looks at.
// STARE marks a near shot of twenty-five seconds or more.
// ELSEWHERE marks news whose men are out of the picture while it is read, FAR a general's fall or an army's end told from high above, HIGH a film from too far away, IDLE one that spends its time beside men who only stand, NEVER news that is not told, UNTOLD the same of a general's fall or the meeting of the lines, and "idle" the seconds of a near shot in which nobody fights there though others fight.
import { foesOf } from "../../src/app/returns.ts";
import { battles } from "../../src/battles/all.ts";
import { addressOf } from "../../src/shared/led.ts";
import { simulate } from "../../src/rules/simulate.ts";
import { Camera, DOWN } from "../../src/view/camera.ts";
import { Captions } from "../../src/view/captions.ts";
import { Chronicle } from "../../src/view/chronicle.ts";
import { Director } from "../../src/view/director.ts";
import { Muster } from "../../src/view/muster.ts";
import { WORDS } from "../../src/view/footage.ts";
import { tidings, type Tiding } from "../../src/view/tidings.ts";

const [address = "cannae", number] = process.argv.slice(2).filter((a) => a !== "--quick"), quick = process.argv.includes("--quick"), [name] = address.split("/"), battle = battles.find((b) => b.id === name)!, side = address.startsWith(addressOf(battle, 1)) ? 1 : 0, { scenario } = foesOf(battle, side)[(Number(address.split("/").at(-1)) || 1) - 1];
const plan = number ? (await import(`../../src/battles/${name}.plans.ts`))[side ? "others" : "trials"][Number(number)].plan : scenario.armies[0].plan, course = simulate(scenario, [plan, scenario.armies[1].plan]);
const muster = new Muster(scenario, { id: scenario.id, starts: 0, longest: 60, ground: { size: [0, 0] } }, { cell: 1, cols: 1, rows: 1, height: [0] }), w = scenario.ground.width * scenario.scale, h = scenario.ground.height * scenario.scale;
const camera = new Camera({ x: 0, y: 0, lift: 0, distance: 1500, heading: 0, pitch: DOWN }, () => 0, { x: w * 0.5, y: h * 0.5, far: Math.max(w, h) * 2.2 });
muster.watch(course, 0);
const started = performance.now(), told = new Chronicle(scenario, course, muster), news = tidings(scenario, course, told), director = new Director(told, camera, news), made = performance.now() - started;
// the page of a laptop, over flat ground
const PAGE = [1280, 800] as const;
director.sees = (x, y) => {
  const p = camera.sight(...PAGE)(x, y);
  return !!p && p[0] >= 0 && p[1] >= 0 && p[0] <= PAGE[0] && p[1] <= PAGE[1];
};
const line = { textContent: "", style: {}, setAttribute() {}, append() {}, replaceChildren() {} };
Object.assign(globalThis, { document: { createElement: (tag: string) => (tag === "p" ? line : { ...line, style: {} }) } });
const words = new Captions(line as unknown as HTMLElement, ["", ""]), spoken = new Set<string>();
words.follow(told, news);
/** Whether the camera stands beside men because something is about to be told of them. */
const awaited = (at: number): boolean => director.scenes.some((s) => s.news.length && at > s.from - 3 && at < s.to);
/** What is hit and hurt in five seconds within some metres of a place. */
const heat = (at: number, x: number, y: number, reach: number): number => told.fights.slice(Math.max(0, Math.floor(at) - 2), Math.floor(at) + 3).flatMap((s) => s ?? []).reduce((n, c) => n + (Math.min(Math.hypot(c.x - x, c.y - y), Math.hypot(c.source[0] - x, c.source[1] - y)) < reach ? c.blows + 0.25 * c.struck + 1.5 * c.hurt : 0), 0);
console.log(`read in ${Math.round(made)} ms, ${told.units.length} battle seconds, ${news.length} pieces of news`);
/** What a viewer must have seen: who decides the end, or anyone of an army that lasts until evening, a general's fall, and the first charge of an army's beasts and chariots, any of them. */
const { scale } = scenario, promised = [
  ...news.filter((n) => n.matter === "end" || n.matter === "evening").map((n) => ({ at: n.tick / 10, units: n.matter === "evening" ? scenario.units.flatMap((u, i) => (u.side === scenario.units[n.unit].side ? [i] : [])) : [n.unit], what: `the end, by ${scenario.units[n.unit].id},` })),
  ...told.falls.filter((f) => scenario.armies.some((a) => a.general === f.name)).map((f) => ({ at: f.second, units: [f.unit], what: `the fall of ${f.name}` })),
  ...["elephants", "chariots"].flatMap((kind) => [0, 1].flatMap((side) => {
    const first = course.happenings.find((h) => (h.kind === "contact" || h.kind === "charge") && h.foe >= 0 && scenario.units[h.unit].kind === kind && scenario.units[h.unit].side === side);
    return first ? [{ at: first.time * scale, units: scenario.units.flatMap((u, i) => (u.kind === kind && u.side === side ? [i] : [])), what: `the ${kind} of ${scenario.armies[side].name}` }] : [];
  })),
], seen = promised.map(() => 0);
/** Whether next to nobody is in the picture around what the camera looks at: men on the horizon do not count, and beside a man, a beast or an engine that one is enough. */
const bare = (at: number): boolean => {
  const { x, y, distance } = camera.now, words = muster.around(at * 10)!.a.words, f = new Float32Array(words.buffer, words.byteOffset, words.length), beside = distance < 30, reach = beside ? 15 : Math.max(60, distance * 1.5);
  for (let i = 0, n = 0; i < words.length; i += WORDS) if (Math.hypot(f[i] - x, f[i + 1] - y) < reach && director.sees(f[i], f[i + 1]) && ++n > (beside ? 0 : 12)) return false;
  return true;
};
/** Whether men of those a piece of news is about are on the page, no farther off than the battle around them. */
const pictured = (n: Tiding, at: number): boolean => n.matter === "ring" || (n.matter === "beasts" ? [n.unit] : [n.unit, n.foe]).every((unit) => {
  if (unit === undefined || unit < 0) return true;
  const { x, y, distance } = camera.now, words = muster.around(at * 10)?.a.words;
  if (!words) return true;
  const f = new Float32Array(words.buffer, words.byteOffset, words.length), { men, people } = muster.roster, reach = 40 + distance * 1.5;
  for (let i = 0, seen = 0; i < people; i++) if ((men[i * 4 + 1] & 65535) === unit && ((words[i * WORDS + 2] >>> 24) & 15) < 3 && Math.hypot(f[i * WORDS] - x, f[i * WORDS + 1] - y) < reach && director.sees(f[i * WORDS], f[i * WORDS + 1]) && ++seen >= (n.who || n.matter === "beasts" ? 1 : 5)) return true;
  return false;
});
// as often as a screen draws: at 15 pictures a second the camera chose other shots, and news went untold that was told here
const FPS = 60, LOOK = 20, end = told.units.length - 1, close = [0, 0, 0, 0];
/** The line on the page. */
let reads: { n: Tiding; until: number; seen: number; all: number } | undefined;
let second = 0, film = 0, last = "", put = { x: 0, y: 0, distance: 0 }, most = 0, waits = 0, idle = 0, idled = 0, beside = 0, frame = 0, empty = 0, stare = 0;
for (; second < end; film += 1 / FPS) {
  if (!quick) muster.watch(course, second * 10);
  while (!quick && !muster.around(second * 10)) await new Promise((r) => (waits++, setTimeout(r, 1)));
  const began = performance.now();
  director.update(1 / FPS, second);
  most = Math.max(most, performance.now() - began);
  const speed = director.speed, then = second, { distance, x, y } = camera.now;
  close[distance < 40 ? 0 : distance < 200 ? 1 : distance < 900 ? 2 : 3]++;
  second = Math.min(end, second + speed / FPS);
  if (distance < 40) stare += 1 / FPS;
  else {
    if (stare >= 25 && !quick) console.log(`STARE ${stare.toFixed(0)} s until ${film.toFixed(0)} s, ${last}`);
    stare = 0;
  }
  for (const n of news) if (n.tick > then * 10 && n.tick <= second * 10) console.log(`${film.toFixed(0).padStart(4)} s  ${then.toFixed(0).padStart(5)}  * ${n.weight} ${n.title}`);
  const said = line.textContent;
  words.tell(second, 1 / FPS, director);
  if (line.textContent !== said) {
    const n = news.find((o) => o.title === line.textContent)!;
    spoken.add(n.title);
    reads = { n, until: film + 4, seen: 0, all: 0 };
    if ((n.matter === "fall" || n.matter === "end") && distance > 160) console.log(`${n.title}: from ${distance.toFixed(0)} m  FAR`);
    console.log(`${film.toFixed(0).padStart(4)} s  ${then.toFixed(0).padStart(5)}  > ${n.title}  ${distance.toFixed(0)} m`);
  }
  // the men it is about stand in the picture while the line is read, or it is told over another one
  if (!quick && reads && film < reads.until) frame % LOOK || (reads.all++, pictured(reads.n, second) && reads.seen++);
  else if (reads && !quick) {
    if (reads.seen < reads.all * 0.6) console.log(`${reads.n.title}: in the picture ${Math.round((reads.seen / reads.all) * 100)}% of the time it is read  ELSEWHERE`);
    reads = undefined;
  }
  if (!quick && frame++ % LOOK === 0) {
    if (bare(then)) empty += LOOK / FPS;
    else {
      if (empty >= 3) console.log(`BARE ${empty.toFixed(0)} s until ${film.toFixed(0)} s, ${last}`);
      empty = 0;
    }
  }
  if (distance < 400 && heat(second, x, y, Math.max(30, distance * 0.6)) < 3 && heat(second, x, y, 1e5) > 60) (idle += 1 / FPS), (idled += 1 / FPS), distance < 40 && !awaited(second) && (beside += 1 / FPS);
  if (director.about !== last && idle > 3) console.log(`                    idle for ${idle.toFixed(0)} s`);
  if (director.about !== last) idle = 0;
  promised.forEach(({ at, units }, i) => {
    if (Math.abs(second - at) >= 12 || distance >= 1500) return;
    // near enough to tell that something happens to them; from close by a unit's place says little, and its men are looked for
    if (distance < 40 && !quick) frame % LOOK === 1 && units.some((unit) => pictured({ matter: "beasts", unit } as Tiding, second)) && (seen[i] += LOOK / FPS);
    else if (units.some((unit) => { const u = told.units[Math.min(end, Math.floor(second))][unit]; return [-0.4, -0.2, 0, 0.2, 0.4].some((k) => director.sees(u.x + Math.cos(u.facing) * u.width * k, u.y - Math.sin(u.facing) * u.width * k)); })) seen[i] += 1 / FPS;
  });
  // a picture that wanders off with the men it follows is said once more
  if (director.about !== last || Math.hypot(x - put.x, y - put.y) > Math.max(100, put.distance)) put = { x, y, distance }, console.log(`${film.toFixed(0).padStart(4)} s  ${then.toFixed(0).padStart(5)}  ${speed.toFixed(1)}x  ${distance.toFixed(0)} m at ${x.toFixed(0)},${y.toFixed(0)}  ${(last = director.about)}`);
}
for (const n of news) if (n.weight >= 0.8 && !spoken.has(n.title)) console.log(`${["fall", "end", "evening"].includes(n.matter) ? "UNTOLD" : "NEVER"} ${n.title}`);
promised.forEach(({ at, what }, i) => console.log(`${seen[i] < 2 ? "UNSEEN" : "seen"} ${what} at ${at.toFixed(0)} s, ${seen[i].toFixed(0)} s in the picture`));
console.log(`idle for ${idled.toFixed(0)} s; the film takes ${(film / 60).toFixed(1)} min; under 40 m, 200 m, 900 m and above: ${close.map((n) => `${Math.round((n / film / FPS) * 100)}%`).join(", ")}; slowest look ${most.toFixed(0)} ms`);
// a film is for seeing men: from too high they are specks, and beside men who only stand there is nothing to see
const high = (close[2] + close[3]) / film / FPS;
if (!quick && high > 0.35) console.log(`HIGH ${Math.round(high * 100)}% of the film from more than 200 m`);
if (!quick && beside > film * 0.2) console.log(`IDLE ${beside.toFixed(0)} s near men who do nothing while others fight`);
process.exit();
