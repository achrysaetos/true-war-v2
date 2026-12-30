// Traces the film of every battle from both sides, or of those named (`zama`, `zama/other`), and says what a viewer would miss: `npm run films`. About ten minutes for all of them.
// UNTOLD: a general falls and no words say so. UNSEEN: the break that decides the battle, a general's fall or the first charge of elephants or chariots is not in the picture. ELSEWHERE: news is told over a picture of something else.
import { execFile } from "node:child_process";
import { availableParallelism } from "node:os";
import { battles } from "../../src/battles/all.ts";

const asked = process.argv.slice(2), names = asked.length ? asked : battles.flatMap((b) => [b.id, `${b.id}/other`]);
const trace = (name: string): Promise<void> => new Promise((done) => execFile(process.execPath, [new URL("./trace.ts", import.meta.url).pathname, name], { maxBuffer: 1e8 }, (error, out) => {
  const bad = out.split("\n").filter((l) => /^BARE|^STARE|^UNSEEN|^UNTOLD|ELSEWHERE$/.test(l)), length = /the film takes [\d.]+ min/.exec(out)?.[0];
  if (error || !length || bad.length) process.exitCode = 1;
  console.log(`${name}: ${length ?? `no film, ${error?.message}`}${bad.map((l) => `\n  ${l.trim()}`).join("")}`);
  done();
}));
await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => {
  for (let name; (name = names.shift()); ) await trace(name);
}));
