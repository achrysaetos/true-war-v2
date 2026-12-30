import type { Recording, Scenario } from "../../../shared/types.ts";
import { countryOf } from "../country.ts";
import { soundsFor } from "../cues.ts";
import { Director, type Ear } from "../director.ts";
import { type Buffers, createPlayer, toBuffers } from "../engine.ts";
import { type SoundName, renderBank } from "../synth/bank.ts";
import { RATE } from "../synth/dsp.ts";

export interface Job {
  scenario: Scenario;
  recording: Recording;
  from: number;
  to: number;
  ear: Ear;
  rain: number;
}

const buffers: Buffers = new Map();
let stocked = "";
/** Milliseconds it took. A battle already in store takes none. */
function made(scenario: Scenario, rain: number, names?: SoundName[]) {
  if (!names && stocked === scenario.id) return 0;
  const wanted = soundsFor(scenario, countryOf(scenario.ground, rain)), start = performance.now();
  for (const m of renderBank(names ? { ...wanted, names } : wanted)) if (m) buffers.set(m[0], toBuffers(m[1]));
  if (!names) stocked = scenario.id;
  return performance.now() - start;
}

/** 16-bit stereo as text, with what is worth knowing about it. */
async function written(context: OfflineAudioContext) {
  const out = await context.startRendering(), pcm = new Int16Array(out.length * 2);
  let clipped = 0, peak = 0, sum = 0;
  for (let c = 0; c < 2; c++) out.getChannelData(c).forEach((v, i) => {
    peak = Math.max(peak, Math.abs(v));
    sum += v * v;
    if (Math.abs(v) > 1) clipped++;
    pcm[i * 2 + c] = Math.max(-1, Math.min(1, v)) * 32767;
  });
  let text = "";
  const bytes = new Uint8Array(pcm.buffer);
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { peak, clipped, rms: Math.sqrt(sum / (out.length * 2)), pcm: btoa(text) };
}

/** Runs the real director and player against a clock that is faster than listening. */
async function play({ scenario, recording, from, to, ear, rain }: Job) {
  const bank = made(scenario, rain), context = new OfflineAudioContext(2, Math.round((to - from) * RATE), RATE), player = createPlayer(context, buffers), director = new Director(scenario, countryOf(scenario.ground, rain));
  player.volume(1);
  const step = (t: number) => player.play(director.update({ recording, time: Math.min(from + t, (recording.frames.length - 1) * recording.step), mode: "watch", ear }, t ? 0.05 : 0));
  step(0);
  for (let t = 0.05; t < to - from; t += 0.05) void context.suspend(t).then(() => {
    step(t);
    return context.resume();
  });
  return { bank, ...(await written(context)) };
}

async function sound(scenario: Scenario, name: SoundName) {
  const bank = made(scenario, 1, [name]), variants = buffers.get(name)!, gap = 0.3;
  const context = new OfflineAudioContext(2, Math.ceil(variants.reduce((s, b) => s + b.duration + gap, 0) * RATE), RATE);
  variants.reduce((at, buffer) => {
    const node = new AudioBufferSourceNode(context, { buffer });
    node.connect(context.destination);
    node.start(at);
    return at + buffer.duration + gap;
  }, 0);
  return { bank, ...(await written(context)) };
}

Object.assign(window, { sounding: { play, sound } });
