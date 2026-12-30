import { layout, SPACING } from "../shared/formation.ts";
import type { CreateField, FieldView, Recording, Scenario, Vec } from "../shared/types.ts";
import { createBlocks } from "./blocks.ts";
import { DOWN, FASTEST, FOV, speedAt } from "./camera.ts";
import { Captions } from "./captions.ts";
import { Chronicle } from "./chronicle.ts";
import { Closer } from "./closer.ts";
import { cornerOf } from "./corner.ts";
import { Director } from "./director.ts";
import { hands } from "./hands.ts";
import { inksOf } from "./inks.ts";
import { lasting } from "./lasting.ts";
import { RACING, STEP } from "./men.ts";
import { Muster } from "./muster.ts";
import { scene } from "./scene.ts";
import { speedometer } from "./speedometer.ts";
import { placeOf } from "./land/places.ts";
import { createSound } from "./sound/index.ts";
import { BattleStage } from "./stage.ts";
import { tidings } from "./tidings.ts";

/** Seconds after the last drag before the camera goes back to filming by itself. */
const RETURNS = 14;

/** While planning nobody moves and only the light and the smoke change, so the picture is drawn anew this many milliseconds apart. */
const STILL = 60;
/** Milliseconds that count as the start of a battle. */
const FIRST = 3000;

/** The battle as living figures on a paper atlas. */
export const createField: CreateField = lasting(paint);

/** The same, with its workings within reach of `dev/view`. */
export async function paint(host: HTMLElement, scenario: Scenario, lost = () => {}): Promise<FieldView & { muster?: Muster; stage?: BattleStage; direct?: () => Director | null }> {
  // the rules and the plan have metres of their own; everything the stage draws is in real ones
  const { scale: K } = scenario, width = scenario.ground.width * K, height = scenario.ground.height * K, corner = cornerOf(scenario), { scenario: scenery, ground } = await scene(scenario);
  const muster = new Muster(scenario, scenery, ground), canvas = document.createElement("canvas");
  const stage = await BattleStage.create(canvas, muster);
  if (!stage) {
    muster.dispose();
    return createBlocks(host, scenario);
  }
  // the flight down from the atlas gets a picture in between, before the page goes on to fight the battle
  await new Promise((r) => setTimeout(r));
  host.append(canvas);
  stage.resize();
  void stage.device.lost.then(({ reason }) => reason !== "destroyed" && lost());
  const captions = new Captions(host, inksOf(scenario)), sound = createSound(scenario, placeOf(scenario.ground.land).rain);

  const { camera } = stage;
  let mode: "plan" | "watch" = "plan", shown: Recording | null = null, director: Director | null = null, takes = false, last = -Infinity, touched = -Infinity, began = 0;
  /** The recording whose first moment the men stand in, and whether the ground is being worn by the one on show. */
  let lined: Recording | null = null, worn = false;
  /** The tick on show. */
  let moment = 0;
  /** When the plan was last drawn and from where, and whether the men of the asked moment are still being worked out. */
  let drawn = { at: -Infinity, view: "" }, waits = false;
  const closer = new Closer(() => ({ x: host.clientWidth, y: host.clientHeight }), scenario);
  /** Straight down and still, the whole field between the title and the buttons, or closer when the player looks closer. */
  const map = (): { x: number; y: number; distance: number; pitch: number; heading: number; lift: number } => {
    const w = host.clientWidth, h = host.clientHeight, { scale: drawn, middle: at } = closer.fit, scale = drawn / K, tall = h / scale;
    const middle = closer.back({ x: w / 2, y: h / 2 }), distance = tall / 2 / Math.tan(FOV / 2) * Math.min(1, Math.max(w / h, 0.4)) / closer.times;
    // looking back while a battle is watched may end nearer than this
    camera.limits.far = Math.max(camera.limits.far, distance);
    return { x: corner.x + width / 2 + (middle.x - at.x) / scale, y: corner.y + height / 2 + (at.y - middle.y) / scale, distance, pitch: DOWN, heading: 0, lift: 0 };
  };
  const speed = speedometer(host, () => stage.pace, () => `${stage.machine}, ${canvas.width} by ${canvas.height}, ${navigator.userAgent.match(/(Firefox|Edg|Chrome|Version)\/[\d.]+/)?.[0] ?? "unknown browser"}`);
  const letGo = hands(camera, host, () => mode === "watch", () => (touched = performance.now()));

  /** The camera and the words for a battle that is about to be watched. */
  const direct = (recording: Recording): Director => {
    const told = new Chronicle(scenario, recording, muster), news = tidings(scenario, recording, told), director = new Director(told, camera);
    director.know(news);
    director.sees = (x, y) => {
      const p = stage.project(x, y);
      return !!p && p[0] >= 0 && p[1] >= 0 && p[0] <= canvas.clientWidth && p[1] <= canvas.clientHeight;
    };
    captions.follow(told, news);
    takes = true;
    return director;
  };

  /** Places along the front of every unit at the start, in real metres. */
  const posts = ({ frames }: Recording): [number, number][] =>
    frames[0].flatMap((s) => Array.from({ length: Math.ceil((s.width * K) / 80) }, (_, i, n = Math.ceil((s.width * K) / 80)): [number, number] => {
      const along = ((i + 0.5) / n - 0.5) * s.width;
      return [(s.at.x + along * Math.sin(s.facing)) * K + corner.x, (s.at.y - along * Math.cos(s.facing)) * K + corner.y];
    }));
  /** The scorpion of every crew at the start: a step before the man who shoots it, who is `middle` in the row. */
  const engines = ({ frames }: Recording) =>
    frames[0].flatMap((s, i) => {
      const u = scenario.units[i];
      if (u.kind !== "engines") return [];
      const { abreast, files, across, back } = layout(u, s.width), c = Math.cos(s.facing), n = Math.sin(s.facing), file = u.companies?.spacing[0] ?? SPACING.engines.file, off = ((files >> 1) - (files - 1) / 2) * file;
      return Array.from({ length: u.companies?.count ?? 1 }, (_, k) => {
        const side = ((k % abreast) - (abreast - 1) / 2) * across + off, ahead = s.depth / 2 - Math.floor(k / abreast) * back;
        return { at: [(s.at.x + c * ahead + n * side) * K + corner.x, (s.at.y + n * ahead - c * side) * K + corner.y] as [number, number], facing: s.facing };
      });
    });
  /** What a watcher has before him, for the report on how smoothly it runs. */
  const part = (time: number): string => (mode === "plan" ? (time === 0 ? "Planning" : "After the battle") : performance.now() - began < FIRST ? "First seconds of the battle" : camera.now.distance < 60 ? "Beside the men" : camera.now.distance < 500 ? "Over a unit" : "Over the field");
  const steered = (): boolean => performance.now() - touched <= RETURNS * 1000;

  return {
    direct: () => director,
    muster,
    stage,
    show(recording, time, times = 1) {
      const now = performance.now(), gap = now - last, dt = Math.min(0.1, gap / 1000);
      last = now;
      let still = false;
      moment = time * K * muster.roster.ticks_per_second;
      if (recording !== shown) (shown = recording), (director = null), (worn = false), stage.arm(engines(recording));
      if (mode === "plan" && time === 0) {
        const moved = lined === recording ? [] : muster.lineUp(recording);
        lined = recording;
        if (moved?.length !== 0) stage.clear(posts(recording));
        if (moved) stage.replace(moved);
        else stage.forget();
        still = moved?.length === 0;
      } else {
        lined = null;
        if (muster.watch(recording, moment, mode === "plan" ? RACING : STEP * times)) stage.restart();
        if (!worn) (worn = true), stage.forget();
      }
      if (mode === "plan" && time === 0) camera.jump(map());
      else if (mode === "plan") {
        // the ending flies up to the map; planning needs it still from the first picture
        camera.ease = 0.45;
        Object.assign(camera.want, map());
        camera.update(dt);
      } else {
        director ??= direct(recording);
        if (steered()) camera.update(dt), (takes = true);
        else {
          if (takes) director.take();
          takes = false;
          director.update(dt, time * K);
        }
      }
      const { x, y, distance, pitch, heading } = camera.now, view = [x, y, distance, host.clientWidth, host.clientHeight].join();
      if (still && view === drawn.view && now - drawn.at < STILL) stage.rest(now);
      else (waits = !stage.draw(time * K, now)), (drawn = { at: now, view });
      if (mode === "plan") captions.clear();
      else if (!waits) captions.draw(time * K, dt, stage, steered() ? null : director);
      sound.update({ recording, time, mode, ear: { x: (x - corner.x) / K, y: (y - corner.y) / K, height: (distance * Math.sin(pitch)) / K, right: -heading } });
      speed.note(part(time), gap, performance.now() - now);
    },
    shown: () => stage.device.queue.onSubmittedWorkDone().then(() => (last = performance.now())),
    // the battle waits for its men, so that it never leaps ahead of the picture
    pace: () => (mode === "plan" ? 1 : waits ? 0 : (director && !steered() ? director.speed(speedAt(camera.now.distance)) : Math.min(FASTEST, speedAt(camera.now.distance))) / K),
    look(how) {
      if (how === "watch") began = performance.now();
      mode = how;
      closer.whole();
      touched = -Infinity;
    },
    clearOf: (words, men) => closer.clearOf(words, men),
    frame: (places, part) => closer.frame(places, part),
    sound: (on) => sound.on(on),
    toScreen(p: Vec) {
      const at = stage.project(p.x * K + corner.x, p.y * K + corner.y);
      return at ? { x: at[0], y: at[1] } : { x: -1e4, y: -1e4 };
    },
    toGround(p: Vec) {
      const at = stage.ground(p.x, p.y);
      return at ? { x: (at[0] - corner.x) / K, y: (at[1] - corner.y) / K } : { x: -1e4, y: -1e4 };
    },
    unitAt: (p) => (shown ? muster.nearest(moment, stage.sight(), p) : -1),
    zoom(at, factor, to) {
      if (mode !== "plan") return;
      closer.zoom(at, factor, to);
      camera.jump(map());
    },
    dispose() {
      letGo();
      speed.dispose();
      sound.dispose();
      stage.destroy();
      muster.dispose();
      canvas.remove();
      captions.dispose();
    },
  };
}
