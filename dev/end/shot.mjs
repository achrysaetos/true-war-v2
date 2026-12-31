// Stills of the ending over the painted field, without a graphics chip. `npx vite --port 5199` first, then
//   node dev/end/shot.mjs OUT_DIR [--size=1280x800] [--battle=cannae] [--other] PLAN...
// PLAN is the number of a trial in NAME.plans.ts, or of one for the other side after --other. About two minutes each.
import { mkdirSync } from "node:fs";
import { chromium, soft } from "../browser.mjs";
const args = process.argv.slice(2), out = args.shift(), size = args.find((a) => a.startsWith("--size="))?.slice(7) ?? "1280x800", battle = args.find((a) => a.startsWith("--battle="))?.slice(9) ?? "cannae", other = args.includes("--other") ? "&other" : "";
const [width, height] = size.split("x").map(Number);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: soft });
try {
  for (const plan of args.filter((a) => !a.startsWith("--"))) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on("pageerror", (e) => console.log("page", e.message));
    await page.goto(`http://localhost:5199/dev/view/index.html?battle=${battle}&plan=${plan}${other}`);
    await page.waitForFunction("window.ready", null, { timeout: 40000 });
    const moments = await page.evaluate(async () => {
      const [{ createEnding }, { inksOf }, { simulate }, { battles }, { nextOf }] = await Promise.all(["/src/end/ending.ts", "/src/view/inks.ts", "/src/rules/simulate.ts", "/src/battles/all.ts", "/src/app/next.ts"].map((file) => import(file)));
      const host = document.body.appendChild(Object.assign(document.createElement("div"), { id: "page" }));
      const still = Object.assign(new Image(), { style: "position:absolute;inset:0;width:100%;height:100%" });
      document.getElementById("field").append(still);
      let time = 0;
      const { field, recording, scenario } = window;
      for (const [i, ink] of inksOf(scenario).entries()) document.body.style.setProperty(["--ours", "--theirs"][i], ink);
      const won = recording.outcome.winner === 0, own = simulate(scenario, scenario.armies.map((a) => a.plan)), next = won && nextOf(battles.find((b) => b.id === scenario.id), location.search.includes("other") ? 1 : 0);
      const way = { onward: next ? [{ ...next, main: true }, { label: "Challenge a friend" }] : [], lesson: !won && own.outcome.winner === 0 && { recording: own, whose: `${scenario.armies[0].general}'s own plan` } };
      const stand = { ...field, look() {}, show: (r, t) => ([window.recording, time] = [r, t]) };
      const ending = createEnding(host, stand, scenario, recording, { plan() {}, watch() {}, slide: (y) => (document.getElementById("field").style.transform = `translateY(${y}px)`), branch() {}, compare() {}, ...way });
      const choices = [...host.querySelectorAll("li button")];
      window.stop = async (i) => {
        choices[i].click();
        ending.tick(10);
        const tick = time * scenario.scale * field.muster.roster.ticks_per_second;
        field.look("plan");
        do {
          field.muster.watch(window.recording, tick, 20);
          await new Promise((r) => setTimeout(r, 20));
        } while (!field.muster.around(tick));
        // the first picture after a jump can come out empty, and the camera is still flying up to the map
        await window.shoot("plan", time);
        const { camera } = field.stage;
        camera.jump(camera.want);
        still.src = (await window.shoot("plan", time)).url;
        await still.decode();
        for (let k = 0; k < 40; k++) ending.tick(0.1);
      };
      return choices.length;
    });
    for (let i = 0; i < moments; i++) {
      await page.evaluate((i) => window.stop(i), i);
      await page.waitForTimeout(1400);
      await page.screenshot({ path: `${out}/${battle}${other ? "-other" : ""}-${plan}-${i + 1}-${size}.png` });
      console.log(`${out}/${battle}${other ? "-other" : ""}-${plan}-${i + 1}-${size}.png`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
