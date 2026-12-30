// Stills of the battle without a graphics chip. `npx vite --port 5199` first, then
//   node dev/view/shot.mjs OUT_DIR [--battle=cannae] [--plan=N] [--land=thermopylae --scale=1.5 --field=1000,700] [--own='{"ground":…}' as src/own/own.ts has it] [--size=1280x800] plan@0 watch@60 watch@90:x,y,distance,heading,pitch
// A time without a place is seen as the film shows it. The film only runs forward, so give such times in order.
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const args = process.argv.slice(2), out = args.shift(), option = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? or;
const [width, height] = option("size", "1280x800").split("x").map(Number);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  args: ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--ignore-gpu-blocklist", "--use-angle=vulkan", "--use-vulkan=swiftshader", "--enable-features=Vulkan", "--disable-vulkan-surface", "--disable-gpu-watchdog"],
});
try {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(m.type(), m.text().slice(0, 1500)));
  page.on("pageerror", (e) => console.log("page", e.message));
  await page.goto(`http://localhost:${option("port", "5199")}/dev/view/index.html?${["battle", "plan", "land", "scale", "field", "own"].filter((k) => option(k)).map((k) => `${k}=${encodeURIComponent(option(k))}`).join("&")}`);
  await page.waitForFunction("window.ready", null, { timeout: 40000 });
  for (const a of args.filter((a) => !a.startsWith("--"))) {
    const [when, where] = a.split(":"), [mode, time] = when.split("@"), n = where?.split(",").map(Number);
    const pose = n && { x: n[0], y: n[1], distance: n[2], heading: n[3] ?? 0, pitch: n[4] ?? 0.9, lift: 0 };
    const url = await page.evaluate(([m, t, p]) => window.shoot(m, t, p), [mode, Number(time), pose]), file = `${out}/${a.replace(/[:,]/g, "_")}.png`;
    // the page's own screenshot leaves the drawing black, so the drawing is laid under the words as a picture
    await page.evaluate(async (src) => {
      const img = document.getElementById("still") ?? Object.assign(document.createElement("img"), { id: "still" });
      img.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
      const canvas = document.querySelector("#field canvas");
      canvas.after(img);
      img.src = src;
      await img.decode();
    }, url);
    writeFileSync(file, await page.screenshot());
    console.log(file, Math.round(await page.evaluate("window.took")), "ms");
  }
} finally {
  await browser.close();
}
