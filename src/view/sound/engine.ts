import { BED_NAMES, type BedName, DUCK, LAND, LANES, type Score, type Shot } from "./director.ts";
import type { LoopName, SoundName } from "./synth/bank.ts";
import { RATE } from "./synth/dsp.ts";

export type Buffers = Map<SoundName, AudioBuffer[]>;

const MOST_VOICES = 40;
/** The compressors give back more than they take, and the limiter lets the first milliseconds through. */
const HEADROOM = 0.8;
/** The unbroken roar carries the battle, against which single sounds stand out. */
const SURF = 1.6;

export function toBuffers(variants: readonly Float32Array[]) {
  return variants.map((data) => {
    const b = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: RATE });
    b.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
    return b;
  });
}

export interface Player {
  play(score: Score): void;
  /** 0 is silent, 1 is as loud as it goes. */
  volume(to: number): void;
  stop(): void;
}

/** Plays scores into any audio context, offline ones too. Sounds that are not in `buffers` yet are skipped. */
export function createPlayer(context: BaseAudioContext, buffers: Buffers): Player {
  const output = new GainNode(context, { gain: 0 });
  const limiter = new DynamicsCompressorNode(context, { threshold: -3, knee: 2, ratio: 20, attack: 0.002, release: 0.12 });
  const glue = new DynamicsCompressorNode(context, { threshold: -14, knee: 12, ratio: 1.8, attack: 0.02, release: 0.35 });
  const surf = new GainNode(context, { gain: SURF }), air = new ConvolverNode(context, { disableNormalization: true });
  surf.connect(glue);
  air.connect(glue);
  glue.connect(limiter).connect(output).connect(context.destination);

  /** A looped texture, which stops working while it cannot be heard. */
  function loop(name: LoopName, offset: number, wet: number) {
    const filter = new BiquadFilterNode(context, { type: "lowpass", frequency: 4000, Q: 0.3 }), gain = new GainNode(context, { gain: 0 }), pan = new StereoPannerNode(context);
    filter.connect(gain).connect(pan).connect(wet ? surf : glue);
    if (wet) pan.connect(new GainNode(context, { gain: wet })).connect(air);
    let source: AudioBufferSourceNode | null = null, heard = 0;
    return {
      set(level: number, cutoff: number, side: number, settle: number) {
        const now = context.currentTime, buffer = buffers.get(name)?.[0];
        if (level > 0) heard = now;
        if (!source && level > 0 && buffer) {
          source = new AudioBufferSourceNode(context, { buffer, loop: true });
          source.connect(filter);
          source.start(now, (offset + now * 0.37) % buffer.duration);
        } else if (source && now - heard > 3) this.stop();
        gain.gain.setTargetAtTime(level, now, settle);
        filter.frequency.setTargetAtTime(cutoff, now, settle);
        pan.pan.setTargetAtTime(side, now, settle);
      },
      stop() {
        source?.stop();
        source?.disconnect();
        source = null;
      },
    };
  }
  const beds = Object.fromEntries(BED_NAMES.map((name, b) => [name, LANES.map((_, i) => loop(name, 2 * i + 0.77 * b, name.endsWith("Near") ? 0.08 : 0.15))])) as Record<BedName, ReturnType<typeof loop>[]>;
  const land = LAND.map((name, i) => [name, loop(name, 1.7 * i, 0)] as const);

  interface Playing { node: AudioBufferSourceNode; out: GainNode; gain: number; slot?: string }
  const live = new Set<Playing>();

  function hush(p: Playing, settle: number) {
    const now = context.currentTime;
    p.out.gain.setTargetAtTime(0, now, settle);
    p.node.stop(now + 6 * settle);
    live.delete(p);
  }

  function strike(shot: Shot) {
    const variants = buffers.get(shot.sound);
    if (!variants) return;
    if (shot.slot) for (const p of live) if (p.slot === shot.slot) hush(p, 0.06);
    if (live.size >= MOST_VOICES) {
      const faintest = [...live].reduce((a, b) => (b.gain < a.gain ? b : a));
      if (faintest.gain >= shot.gain) return;
      hush(faintest, 0.015);
    }
    const node = new AudioBufferSourceNode(context, { buffer: variants[shot.variant % variants.length], playbackRate: shot.rate });
    const filter = new BiquadFilterNode(context, { type: "lowpass", frequency: shot.cutoff, Q: 0.3 }), out = new GainNode(context, { gain: shot.gain });
    const pan = new StereoPannerNode(context, { pan: shot.pan }), send = new GainNode(context, { gain: shot.wet });
    node.connect(filter).connect(out).connect(pan).connect(shot.key ? limiter : glue);
    pan.connect(send).connect(air);
    const playing: Playing = { node, out, gain: shot.gain, slot: shot.slot };
    live.add(playing);
    node.onended = () => {
      live.delete(playing);
      pan.disconnect();
      send.disconnect();
    };
    node.start(context.currentTime + shot.delay);
  }

  return {
    play(score) {
      const now = context.currentTime, open = buffers.get("openAir");
      if (!air.buffer && open) {
        const both = new AudioBuffer({ length: open[0].length, numberOfChannels: 2, sampleRate: RATE });
        open.forEach((side, c) => both.copyToChannel(side.getChannelData(0), c));
        air.buffer = both;
      }
      if (score.cut) for (const p of live) hush(p, 0.04);
      for (const name of BED_NAMES) score.beds[name].forEach(({ gain, cutoff }, i) => beds[name][i].set(gain, cutoff, LANES[i], score.cut ? 0.05 : 0.16));
      for (const [name, l] of land) l.set(score.land[name].gain, 16000, score.land[name].pan, name === "pencil" ? 0.05 : 0.5);
      surf.gain.setTargetAtTime(SURF * score.duck, now, score.duck < 1 ? 0.04 : 0.4);
      if (score.shots.some((shot) => shot.turns)) for (const p of live) p.out.gain.setTargetAtTime(p.gain * DUCK.turn, now, 0.05);
      for (const shot of score.shots) strike(shot);
    },
    volume: (to) => output.gain.setTargetAtTime(to * HEADROOM, context.currentTime, 0.08),
    stop() {
      for (const p of live) hush(p, 0.01);
      for (const name of BED_NAMES) for (const l of beds[name]) l.stop();
      for (const [, l] of land) l.stop();
      output.disconnect();
    },
  };
}
