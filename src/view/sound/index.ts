import type { Scenario } from "../../shared/types.ts";
import { countryOf } from "./country.ts";
import { soundsFor } from "./cues.ts";
import { Director, type Heard } from "./director.ts";
import { type Buffers, createPlayer, type Player, toBuffers } from "./engine.ts";
import { type SoundName, renderBank, type Wanted } from "./synth/bank.ts";
import { RATE } from "./synth/dsp.ts";

export type { Heard } from "./director.ts";

export interface BattleSound {
  on(yes: boolean): void;
  /** Call it for every picture, also while paused. */
  update(now: Heard): void;
  dispose(): void;
}

/** Makes the sounds in a worker, or in short breaths between pictures where there is none. Returns a way to stop. */
function fill(wanted: Wanted, add: (name: SoundName, variants: Float32Array[]) => void): () => void {
  const have = new Set<SoundName>();
  let stopped = false, worker: Worker | undefined;
  const take = ([name, variants]: [SoundName, Float32Array[]]) => {
    have.add(name);
    add(name, variants);
  };
  function here() {
    const rest = renderBank({ ...wanted, names: wanted.names.filter((n) => !have.has(n)) });
    const slice = () => {
      const until = performance.now() + 8;
      while (!stopped && performance.now() < until) {
        const { value, done } = rest.next();
        if (done) return;
        if (value) take(value);
      }
      if (!stopped) setTimeout(slice, 8);
    };
    setTimeout(slice);
  }
  try {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<[SoundName, Float32Array[]] | null>) => (data ? take(data) : worker!.terminate());
    worker.onerror = () => {
      worker!.terminate();
      if (!stopped) here();
    };
    worker.postMessage(wanted);
  } catch {
    here();
  }
  return () => {
    stopped = true;
    worker?.terminate();
  };
}

/** Pictures come faster than the ear can follow. */
const EVERY = 0.03;

/** `rain` is how hard it is seen to rain, 0 to 1. */
export function createSound(scenario: Scenario, rain = 0): BattleSound {
  if (typeof AudioContext === "undefined") return { on() {}, update() {}, dispose() {} };
  const country = countryOf(scenario.ground, rain), buffers: Buffers = new Map(), director = new Director(scenario, country);
  const stopFilling = fill(soundsFor(scenario, country), (name, variants) => buffers.set(name, toBuffers(variants)));
  let context: AudioContext | null = null, player: Player | null = null;
  let wanted = false, last = performance.now(), resting: ReturnType<typeof setTimeout> | undefined;

  /** Browsers keep a page silent until it is touched, and a phone may stop it again at any time. */
  const wake = () => {
    if (wanted && !document.hidden && context && context.state !== "running") context.resume().catch(() => {});
  };
  const rest = () => void context?.suspend().catch(() => {});
  const seen = () => (document.hidden ? rest() : wake());
  addEventListener("pointerdown", wake);
  addEventListener("keydown", wake);
  document.addEventListener("visibilitychange", seen);

  return {
    on(yes) {
      wanted = yes;
      clearTimeout(resting);
      if (yes && !context) {
        try {
          context = new AudioContext({ sampleRate: RATE });
          player = createPlayer(context, buffers);
        } catch {
          context = null;
        }
      }
      player?.volume(yes ? 1 : 0);
      if (yes) wake();
      else resting = setTimeout(rest, 500);
    },
    update(now) {
      const at = performance.now(), elapsed = (at - last) / 1000;
      if (elapsed < EVERY) return;
      last = at;
      // The director listens even while nothing plays, so that turning the sound on is not heard as a change of plan.
      const score = director.update(now, elapsed);
      if (wanted && context?.state === "running") player?.play(score);
    },
    dispose() {
      wanted = false;
      stopFilling();
      clearTimeout(resting);
      removeEventListener("pointerdown", wake);
      removeEventListener("keydown", wake);
      document.removeEventListener("visibilitychange", seen);
      player?.stop();
      context?.close().catch(() => {});
      context = null;
    },
  };
}
