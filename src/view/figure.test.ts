import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { type Cut, unpack } from "./figure.ts";

test("every figure unpacks into triangles that name its own corners", async () => {
  const here = new URL("./figures/", import.meta.url);
  for (const file of readdirSync(here).filter((f) => f.endsWith(".png"))) {
    const cuts = (JSON.parse(readFileSync(new URL(file.replace(".png", ".json"), here), "utf8")) as { lods: Cut[] }[]).flatMap((f) => f.lods), view = new DataView((await unpack(new Uint8Array(readFileSync(new URL(file, here))), cuts)).buffer);
    assert.equal(view.byteLength % 4, 0, `${file} ends within a word`);
    for (const { i, nv, ni } of cuts) {
      const named = Array.from({ length: ni }, (_, k) => view.getUint16(i + k * 2, true));
      assert.ok(named.length > 0 && named.every((c) => c < nv), `${file} names a corner it does not have`);
    }
  }
});
