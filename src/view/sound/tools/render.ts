import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { build } from "vite";
import type { Happening, Plan, Scenario, Side, Simulate } from "../../../shared/types.ts";
import type { Job } from "./offline.ts";
import { above, field, fight, happening } from "./staged.ts";

const HELP = `node --experimental-strip-types src/view/sound/tools/render.ts [options] <job> ...
  battle:FROM:TO          seconds FROM to TO of the battle, or to its end without TO
  break:0  waver:1  ...   one happening of any kind, told of a unit of side 0 or 1, at second 5
  fight:0                 a fight that side 0 or 1 is winning
  roarMine  cheer.gaul    a sound of the bank by its name
  --out FOLDER   where the WAV files go (default dist/sound)
  --battle NAME  a file of src/battles that exports a scenario by its own name (default cannae)
  --ear X,Y,HEIGHT[,RIGHT]  where the picture looks and from how high (default the middle of the field, 300 m up)`;
const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: "string", default: "dist/sound" }, battle: { type: "string", default: "cannae" }, ear: { type: "string" }, help: { type: "boolean" } } });
if (values.help || !positionals.length) {
  console.log(HELP);
  process.exit();
}

const root = new URL("../../../", import.meta.url);
const scenario = (await import(new URL(`battles/${values.battle}.ts`, root).href))[values.battle] as Scenario;
const [x, y, height, right = 0] = values.ear?.split(",").map(Number) ?? [scenario.ground.width / 2, scenario.ground.height / 2, 300];
const { rain } = scenario.ground.land ? ((await import(new URL(`view/land/places/${scenario.ground.land}.ts`, root).href)).default as { rain: number }) : { rain: 0 };
const ear = { x, y, height, right };

async function job(name: string): Promise<{ call: "play"; job: Job } | { call: "sound"; name: string }> {
  const [what, a, b] = name.split(":");
  if (what === "battle") {
    const { simulate } = (await import(new URL("rules/simulate.ts", root).href)) as { simulate: Simulate };
    const recording = simulate(scenario, scenario.armies.map((army) => army.plan) as [Plan, Plan]), end = (recording.frames.length - 1) * recording.step;
    return { call: "play", job: { scenario, recording, from: Number(a ?? 0), to: b ? Number(b) : end + 6, ear, rain } };
  }
  if (a === undefined) return { call: "sound", name };
  const side = Number(a) as Side, recording = what === "fight" ? fight(side) : happening(what as Happening["kind"], side);
  return { call: "play", job: { scenario: field, recording, from: what === "fight" ? 0 : 4, to: what === "fight" ? 12 : 10, ear: values.ear ? ear : above(), rain: 0 } };
}

function wav(pcm: Buffer) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(44100, 24);
  h.writeUInt32LE(44100 * 4, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

const built = await build({ configFile: false, logLevel: "error", build: { write: false, lib: { entry: fileURLToPath(new URL("offline.ts", import.meta.url)), formats: ["iife"], name: "offline" } } });
const { output } = (Array.isArray(built) ? built[0] : built) as { output: { code: string }[] };
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on("pageerror", (e: Error) => {
    console.error(e);
    process.exitCode = 1;
  });
  await page.addScriptTag({ content: output[0].code });
  mkdirSync(values.out, { recursive: true });
  for (const name of positionals) {
    const start = performance.now(), one = await job(name);
    const got = await page.evaluate(([scenario, one]: any) => ((s) => (one.call === "play" ? s.play(one.job) : s.sound(scenario, one.name)))((window as any).sounding), [scenario, one]);
    const file = `${values.out}/${name.replaceAll(":", "-")}.wav`;
    writeFileSync(file, wav(Buffer.from(got.pcm, "base64")));
    console.log(`${file}: peak ${got.peak.toFixed(2)}, loudness ${(20 * Math.log10(got.rms)).toFixed(1)} dB, ${got.clipped} clipped samples, ${((performance.now() - start) / 1000).toFixed(1)} s of which ${(got.bank / 1000).toFixed(1)} s making sounds`);
  }
} finally {
  await browser.close();
}
