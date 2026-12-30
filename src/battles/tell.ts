/** Tells one trial battle in words. `npm run tell -- cannae "Hannibal's trap" [seconds between tables] [--other]` */
import { simulate } from "../rules/simulate.ts";
import { trialsOf } from "./trials.ts";

const [battle = "cannae", wanted = "", every = "0"] = process.argv.slice(2).filter((a) => a !== "--other");
const { scenario, trials } = await trialsOf(battle, process.argv.includes("--other"));
const trial = trials.find((t) => t.name.toLowerCase().includes(wanted.toLowerCase()));
if (!trial) throw new Error(`No trial like "${wanted}". There are: ${trials.map((t) => t.name).join("; ")}`);
const { frames, step, happenings, outcome } = simulate(scenario, [trial.plan, scenario.armies[1].plan]);
const id = (i: number) => scenario.units[i]?.id ?? "";
const lines = happenings.map((h) => ({ time: h.time, text: `${h.kind.padEnd(9)} ${id(h.unit).padEnd(15)} ${(h.what ?? "").padEnd(24)} ${id(h.foe)}` }));
if (+every)
  for (let t = 0; t < frames.length * step; t += +every)
    lines.push({
      time: t,
      text: frames[Math.round(t / step)]
        .map((u, i) => `\n         ${id(i).padEnd(15)} ${u.at.x.toFixed(0).padStart(4)},${u.at.y.toFixed(0).padEnd(4)} ${u.morale.toFixed(2)} ${u.doing.padEnd(9)} ${String(u.hit ?? "").padEnd(6)} ${id(u.foe)}`)
        .join(""),
    });
lines.sort((a, b) => a.time - b.time);
console.log(trial.name);
for (const { time, text } of lines) console.log(time.toFixed(1).padStart(6), text);
console.log(outcome);
