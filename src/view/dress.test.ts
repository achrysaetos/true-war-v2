import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { DRESS } from "./dress.ts";

test("everyone who has clothes also has a sculpted figure", () => {
  for (const [kind, { figures }] of Object.entries(DRESS)) for (const f of figures) assert.ok(existsSync(new URL(`./figures/${f}.fig`, import.meta.url)) && existsSync(new URL(`./figures/${f}.json`, import.meta.url)), `${kind} wants ${f}`);
});
