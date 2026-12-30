// How smoothly the built game runs in a real browser, from the atlas to the end of a battle. `npm run build` first, then
//   node dev/bench/bench.mjs OUT.json [--battle=cannae] [--channel=chrome] [--size=1440x900] [--dpr=2] [--watch=60] [--headed] [--soft]
// `--watch` is seconds of film to follow, `--soft` draws without a graphics chip. The game is not changed: the page is wrapped from outside.
// Playwright has to be installed, for example with `npm install --no-save playwright`.
import { createReadStream, existsSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, join, normalize } from "node:path";
import { gzipSync } from "node:zlib";
const { chromium } = createRequire(import.meta.url)("playwright");
const args = process.argv.slice(2), out = args.shift(), option = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? or, has = (name) => args.includes(`--${name}`);
const [width, height] = option("size", "1440x900").split("x").map(Number), battle = option("battle", "cannae"), dist = join(import.meta.dirname, "../../dist");
const KINDS = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };
const server = createServer((ask, give) => {
  const file = join(dist, normalize(new URL(ask.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  if (!file.startsWith(dist) || !existsSync(file)) return give.writeHead(404).end();
  give.writeHead(200, { "content-type": KINDS[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(give);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const home = `http://127.0.0.1:${server.address().port}/`;

/** Runs in the page before the game: times every picture, every pass on the graphics chip and every long halt. */
function watchPage() {
  const seen = (window.seen = { frames: [], gpu: {}, halts: [], wrote: 0, buffers: 0, textures: 0 });
  new PerformanceObserver((l) => l.getEntries().forEach((e) => seen.halts.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: "longtask", buffered: true });
  const next = window.requestAnimationFrame.bind(window);
  let last = 0;
  window.requestAnimationFrame = (f) => next((now) => {
    const began = performance.now(), wrote = seen.wrote;
    f(now);
    seen.frames.push([now, last ? now - last : 0, performance.now() - began, seen.wrote - wrote]);
    last = now;
  });
  if (!window.GPUAdapter) return;
  const ask = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (how = {}) {
    const timed = this.features.has("timestamp-query"), device = await ask.call(this, { ...how, requiredFeatures: [...(how.requiredFeatures ?? []), ...(timed ? ["timestamp-query"] : [])] });
    const write = device.queue.writeBuffer.bind(device.queue);
    device.queue.writeBuffer = (b, at, data, from = 0, size) => ((seen.wrote += size ? size * (data.BYTES_PER_ELEMENT ?? 1) : data.byteLength), write(b, at, data, from, size));
    const buffer = device.createBuffer.bind(device), texture = device.createTexture.bind(device);
    device.createBuffer = (d) => ((seen.buffers += d.size), buffer(d));
    device.createTexture = (d) => {
      const [w, h = 1, n = 1] = Array.isArray(d.size) ? d.size : [d.size.width, d.size.height, d.size.depthOrArrayLayers], bytes = { rgba16float: 8, rgba32float: 16, r8unorm: 1 }[d.format] ?? 4;
      seen.textures += w * h * n * bytes * (d.sampleCount ?? 1);
      return texture(d);
    };
    if (!timed) return device;
    const MOST = 32, spare = [];
    const encoder = device.createCommandEncoder.bind(device), submit = device.queue.submit.bind(device.queue);
    device.createCommandEncoder = (d) => {
      const enc = encoder(d), names = [];
      const set = spare.pop() ?? { times: device.createQuerySet({ type: "timestamp", count: MOST }), raw: buffer({ size: MOST * 8, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }), back: buffer({ size: MOST * 8, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }) };
      for (const kind of ["beginRenderPass", "beginComputePass"]) {
        const begin = enc[kind].bind(enc);
        enc[kind] = (p = {}) => {
          const k = names.length * 2;
          if (k + 1 >= MOST) return begin(p);
          names.push(p.label ?? kind);
          return begin({ ...p, timestampWrites: { querySet: set.times, beginningOfPassWriteIndex: k, endOfPassWriteIndex: k + 1 } });
        };
      }
      const finish = enc.finish.bind(enc);
      enc.finish = (d) => {
        if (names.length) enc.resolveQuerySet(set.times, 0, names.length * 2, set.raw, 0), enc.copyBufferToBuffer(set.raw, 0, set.back, 0, MOST * 8);
        const done = finish(d);
        done.after = () => {
          const at = performance.now();
          set.back.mapAsync(GPUMapMode.READ).then(() => {
            const t = new BigUint64Array(set.back.getMappedRange().slice(0));
            set.back.unmap();
            spare.push(set);
            // passes overlap on some chips, so the whole is from the first start to the last end
            let first = t[0], end = t[1];
            names.forEach((name, k) => {
              const [a, b] = [t[k * 2], t[k * 2 + 1]];
              (seen.gpu[name] ??= []).push([at, Number(b - a) / 1e6]);
              if (a < first) first = a;
              if (b > end) end = b;
            });
            (seen.gpu.whole ??= []).push([at, Number(end - first) / 1e6]);
          }, () => {});
        };
        return done;
      };
      return enc;
    };
    device.queue.submit = (all) => (submit(all), all.forEach((c) => c.after?.()));
    return device;
  };
}

const soft = ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--ignore-gpu-blocklist", "--use-angle=vulkan", "--use-vulkan=swiftshader", "--enable-features=Vulkan", "--disable-vulkan-surface", "--disable-gpu-watchdog"];
const browser = await chromium.launch({ channel: option("channel"), headless: !has("headed"), args: [...(has("soft") ? soft : ["--enable-unsafe-webgpu"]), "--enable-precise-memory-info", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"] });
const report = { battle, size: [width, height], dpr: Number(option("dpr", "2")), browser: browser.version(), problems: [] };
const quantile = (all, q) => all.toSorted((a, b) => a - b)[Math.min(all.length - 1, Math.floor(all.length * q))] ?? 0, round = (x) => Math.round(x * 100) / 100;
const spread = (all) => ({ half: round(quantile(all, 0.5)), slow: round(quantile(all, 0.95)), worst: round(Math.max(0, ...all)) });
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: report.dpr }), arrived = [];
  page.setDefaultTimeout(180000);
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && report.problems.push(m.text().slice(0, 400)));
  page.on("pageerror", (e) => report.problems.push(String(e.message)));
  page.on("response", async (r) => arrived.push({ url: r.url().split("/").pop(), body: await r.body().catch(() => Buffer.alloc(0)) }));
  await page.addInitScript(watchPage);
  /** What happened on the page while `act` ran. */
  const during = async (name, act) => {
    let from = await page.evaluate("performance.now()");
    const before = arrived.length;
    if ((await act()) === "anew") from = 0;
    const got = await page.evaluate((from) => {
      const { frames, gpu, halts, buffers, textures } = window.seen, till = performance.now();
      return { took: till - from, frames: frames.filter((f) => f[0] > from), gpu: Object.fromEntries(Object.entries(gpu).map(([k, v]) => [k, v.filter((g) => g[0] > from).map((g) => g[1])]).filter(([, v]) => v.length)), halts: halts.filter((h) => h[0] + h[1] > from), buffers, textures, heap: performance.memory?.usedJSHeapSize, label: [...document.querySelectorAll("#field div")].map((d) => d.textContent).find((t) => /pictures a second/.test(t)) };
    }, from);
    const gaps = got.frames.slice(1).map((f) => f[1]), files = arrived.slice(before);
    const line = { name, seconds: round(got.took / 1000), rate: round((1000 * gaps.length) / gaps.reduce((a, b) => a + b, 0)), gap: spread(gaps), late: gaps.filter((g) => g > 25).length, page: spread(got.frames.map((f) => f[2])), wrote: spread(got.frames.map((f) => f[3] / 1e6)), gpu: Object.fromEntries(Object.entries(got.gpu).map(([k, v]) => [k, spread(v)])), halts: got.halts, chipMegabytes: round((got.buffers + got.textures) / 1e6), heapMegabytes: round(got.heap / 1e6), quality: got.label };
    if (files.length) line.files = { count: files.length, megabytes: round(files.reduce((n, f) => n + f.body.length, 0) / 1e6), squeezed: round(files.reduce((n, f) => n + (/\.(webp|png|woff2)$/.test(f.url) ? f.body.length : gzipSync(f.body).length), 0) / 1e6) };
    (report.parts ??= []).push(line);
    console.log(`${name.padEnd(22)} ${String(line.seconds).padStart(6)} s  ${String(line.rate).padStart(6)} a second, gap ${line.gap.half}/${line.gap.slow}/${line.gap.worst} ms, ${line.late} late; page ${line.page.half}/${line.page.slow}/${line.page.worst}; chip ${line.gpu.whole ? `${line.gpu.whole.half}/${line.gpu.whole.slow}/${line.gpu.whole.worst}` : "?"}; halts ${line.halts.map((h) => h[1]).join(" ") || "none"}${line.files ? `; ${line.files.megabytes} MB (${line.files.squeezed} squeezed)` : ""} ${line.quality ?? ""}`);
  };
  report.chip = null;
  await during("open the atlas", async () => {
    await page.goto(home, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
  });
  report.chip = await page.evaluate(async () => {
    const a = await navigator.gpu?.requestAdapter();
    return a && { vendor: a.info.vendor, architecture: a.info.architecture, description: a.info.description, cores: navigator.hardwareConcurrency };
  });
  console.log(report.chip);
  await during("fly to the field", async () => {
    // drawn without a chip the flight takes minutes, so there the page opens on the field
    if (has("soft")) await page.goto("about:blank"), await page.goto(`${home}#${battle}`);
    else await page.evaluate((id) => (location.hash = id), battle);
    await page.waitForSelector("#page button.main");
    await page.waitForSelector(".corner:not([hidden])");
    if (has("soft")) return "anew";
  });
  await page.keyboard.press("f");
  await during("look at the plan", () => page.waitForTimeout(5000));
  await during("drag units about", async () => {
    for (let k = 0; k < 4; k++) {
      const x = width * (0.3 + 0.12 * k), y = height * 0.62;
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (let i = 0; i < 60; i++) await page.mouse.move(x + 80 * Math.sin(i / 10), y + i), await page.waitForTimeout(16);
      await page.mouse.up();
    }
  });
  await page.screenshot({ path: out.replace(/\.json$/, "-plan.png") });
  await page.evaluate((id) => (localStorage.removeItem(`plan-${id}`)), battle);
  await during("the battle starts", async () => {
    await page.click("#page button.main");
    await page.waitForTimeout(3000);
  });
  const watch = Number(option("watch", "60"));
  for (let k = 0; k < watch; k += 10) await during(`film from ${k + 3} s`, () => page.waitForTimeout(Math.min(10, watch - k) * 1000));
  await page.screenshot({ path: out.replace(/\.json$/, "-film.png") });
  // drags and jumps through the battle, as an impatient player does
  await during("jump about in time", async () => {
    for (const share of [0.7, 0.2, 0.9, 0.5]) {
      await page.evaluate((share) => {
        const line = document.querySelector("#page .line input");
        line.value = String(Number(line.max) * share);
        line.dispatchEvent(new Event("input"));
      }, share);
      await page.waitForTimeout(1500);
    }
  });
} finally {
  writeFileSync(out, JSON.stringify(report, null, 1));
  if (report.problems.length) console.log("problems", report.problems.slice(0, 8));
  await browser.close();
  server.close();
}
