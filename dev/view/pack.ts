// Squeezes figures brought over from version 1: `npm run pack` turns every NAME.bin in src/view/figures into the picture NAME.png and removes it.
import { readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Cut, pack, unpack } from "../../src/view/figure.ts";

const here = join(import.meta.dirname, "../../src/view/figures");
for (const file of readdirSync(here).filter((f) => f.endsWith(".bin"))) {
  const name = join(here, file.slice(0, -4)), raw = new Uint8Array(readFileSync(`${name}.bin`)), cuts = (JSON.parse(readFileSync(`${name}.json`, "utf8")) as { lods: Cut[] }[]).flatMap((f) => f.lods);
  const packed = await pack(raw, cuts), back = await unpack(new Uint8Array(packed), cuts);
  // the few bytes between two parts carry nothing
  for (const { v, nv, i, ni } of cuts) for (const [from, to] of [[v, v + nv * 20], [i, i + ni * 2]]) if (Buffer.compare(raw.subarray(from, to), back.subarray(from, to))) throw new Error(`${file} did not come back whole`);
  writeFileSync(`${name}.png`, packed);
  unlinkSync(`${name}.bin`);
  console.log(file, raw.length, "to", packed.length);
}
