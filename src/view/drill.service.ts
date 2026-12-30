import type { Recording, Scenario } from "../shared/types.ts";
import type { News } from "./arms.ts";
import { Drill } from "./drill.ts";
import { WORDS } from "./footage.ts";
import { RATE } from "./men.ts";

/** What the page asks: a battlefield, a run of a battle from some tick, how far to go on, or a used frame to write into again. */
export type Ask = { scenario: Scenario; trees: Float32Array } | { run: number; from: number; course?: Recording } | { until: number; stride: number } | { spare: Uint32Array };
export interface Answer { run: number; words: Uint32Array; news: News }

/** Used frames worth keeping. */
const SPARES = 6;

/** Works the soldiers out as they are asked for, frame by frame. Runs in a worker, or on the page itself where no worker starts. */
export function serve(answer: (a: Answer) => void): (ask: Ask) => void {
  let drill: Drill, run = 0, until = -1, stride = 1, done = true, busy = false;
  const spares: Uint32Array[] = [];
  // a message to itself lets whatever else is waiting in between two frames
  const again = new MessageChannel();
  again.port1.onmessage = () => ((busy = false), work());

  const send = (news: News): void => {
    const words = spares.pop() ?? new Uint32Array(drill.people * WORDS);
    drill.write(words);
    done = news.done;
    answer({ run, words, news });
  };
  const work = (): void => {
    if (busy || done || drill.tick >= until) return;
    send(drill.step(stride));
    busy = true;
    again.port2.postMessage(0);
  };
  return (ask) => {
    if ("scenario" in ask) return void (drill = new Drill(ask.scenario, ask.trees));
    if ("spare" in ask) spares.length < SPARES && spares.push(ask.spare);
    else if ("until" in ask) ({ until, stride } = ask);
    else {
      if (ask.course) drill.take(ask.course);
      run = ask.run;
      send(drill.raise(ask.from / RATE));
    }
    work();
  };
}
