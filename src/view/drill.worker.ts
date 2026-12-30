import type { Recording, Scenario } from "../shared/types.ts";
import { Drill, RATE, type News } from "./drill.ts";
import { WORDS } from "./recording.ts";

/** What the page asks: a battlefield, a run of a battle from some tick, how far to go on, or a used frame to write into again. */
export type Ask = { scenario: Scenario } | { run: number; from: number; course?: Recording } | { until: number; stride: number } | { spare: Uint32Array };
export interface Answer { run: number; words: Uint32Array; news: News }

const scope = self as unknown as { onmessage: (e: MessageEvent<Ask>) => void; postMessage: (a: Answer, give: Transferable[]) => void };
/** Used frames worth keeping. */
const SPARES = 6;
let drill: Drill, run = 0, until = -1, stride = 1, done = true, busy = false;
const spares: Uint32Array[] = [];
// a message to itself lets the page's own messages in between two frames
const again = new MessageChannel();
again.port1.onmessage = () => ((busy = false), work());

function send(news: News): void {
  const words = spares.pop() ?? new Uint32Array(drill.people * WORDS);
  drill.write(words);
  done = news.done;
  scope.postMessage({ run, words, news }, [words.buffer as ArrayBuffer]);
}
function work(): void {
  if (busy || done || drill.tick >= until) return;
  send(drill.step(stride));
  busy = true;
  again.port2.postMessage(0);
}
scope.onmessage = ({ data }) => {
  if ("scenario" in data) drill = new Drill(data.scenario);
  else if ("spare" in data) spares.length < SPARES && spares.push(data.spare);
  else if ("until" in data) ({ until, stride } = data);
  else {
    if (data.course) drill.take(data.course);
    run = data.run;
    drill.raise(data.from / RATE);
    send({ tick: drill.tick, blows: [], shots: [], done: false });
  }
  if (!("scenario" in data)) work();
};
