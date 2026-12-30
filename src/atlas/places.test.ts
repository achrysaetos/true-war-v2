import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { battles } from "../battles/all.ts";
import type { BattlePlace } from "./place.ts";

for (const { id } of battles)
  test(`${id} can be reached from the atlas`, async () => {
    const place: BattlePlace = (await import(`./battles/${id}.ts`)).default;
    assert.equal(place.id, id);
    for (const sheet of place.sheets)
      for (const end of [".json", ".webp", "-shore.webp", "-h.png"]) assert.ok(existsSync(new URL(`./sheets/${sheet}${end}`, import.meta.url)), `${sheet}${end}`);
  });
