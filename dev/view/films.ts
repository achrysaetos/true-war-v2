// Traces the film of every battle from both sides, or of those named (`zama`, `zama/carthage`, or `zama/2` against his next plan), and says what a viewer would miss: `npm run films`. About ten minutes for all of them; with `-- --quick` under a minute, but it looks for no empty pictures and no long stares.
// UNTOLD: a general falls and no words say so. UNSEEN: the break that decides the battle, a general's fall or the first charge of elephants or chariots is not in the picture. ELSEWHERE: news is told over a picture of something else.
import { execFile } from "node:child_process";
import { availableParallelism } from "node:os";
import { battles } from "../../src/battles/all.ts";
import { addressOf } from "../../src/shared/led.ts";

const asked = process.argv.slice(2), named = asked.filter((a) => !a.startsWith("--")), quick = asked.filter((a) => a === "--quick"), names = named.length ? named : battles.flatMap((b) => [addressOf(b, 0), addressOf(b, 1)]);
const trace = (name: string): Promise<void> => new Promise((done) => execFile(process.execPath, [new URL("./trace.ts", import.meta.url).pathname, name, ...quick], { maxBuffer: 1e8 }, (error, out) => {
  const bad = out.split("\n").filter((l) => /^BARE|^STARE|^UNSEEN|^UNTOLD|^HIGH|^IDLE|(ELSEWHERE|FAR)$/.test(l)), length = /the film takes [\d.]+ min/.exec(out)?.[0];
  if (error || !length || bad.length) process.exitCode = 1;
  console.log(`${name}: ${length ?? `no film, ${error?.message}`}${bad.map((l) => `\n  ${l.trim()}`).join("")}`);
  done();
}));
await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => {
  for (let name; (name = names.shift()); ) await trace(name);
}));
