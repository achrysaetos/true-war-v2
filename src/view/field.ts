import type { CreateField, FieldView, Recording, Scenario, Vec } from "../shared/types.ts";
import { createBlocks } from "./blocks.ts";
import { DOWN, FASTEST, FOV, speedAt } from "./camera.ts";
import { Captions } from "./captions.ts";
import { Chronicle } from "./chronicle.ts";
import { Closer, whole } from "./closer.ts";
import { Director } from "./director.ts";
import { hands } from "./hands.ts";
import { inksOf } from "./inks.ts";
import { Muster } from "./muster.ts";
import { scene } from "./scene.ts";
import { speedometer } from "./speedometer.ts";
import { createSound } from "./sound/index.ts";
import { BattleStage } from "./stage.ts";
import { tidings } from "./tidings.ts";

/** Seconds after the last drag before the camera goes back to filming by itself. */
const RETURNS = 14;

/** The battle as living figures on a paper atlas. */
export const createField: CreateField = paint;

/** The same, with its workings within reach of `dev/view`. */
export async function paint(host: HTMLElement, scenario: Scenario): Promise<FieldView & { muster?: Muster; stage?: BattleStage; direct?: () => Director | null }> {
  // the rules and the plan have metres of their own; everything the stage draws is in real ones
  const { scale: K } = scenario, width = scenario.ground.width * K, height = scenario.ground.height * K, { scenario: scenery, ground } = scene(scenario);
  const muster = new Muster(scenario, scenery, ground), canvas = document.createElement("canvas");
  const stage = await BattleStage.create(canvas, muster);
  if (!stage) return createBlocks(host, scenario);
  host.append(canvas);
  const captions = new Captions(host, inksOf(scenario)), sound = createSound(scenario);

  const { camera } = stage;
  let mode: "plan" | "watch" = "plan", shown: Recording | null = null, director: Director | null = null, takes = false, last = performance.now(), touched = -Infinity;
  /** The recording whose first moment the men stand in, and whether the ground is being worn by the one on show. */
  let lined: Recording | null = null, worn = false;
  /** Whether the last picture could be drawn. On a slow computer the men may not be worked out yet, and the battle waits for them. */
  let drawn = true;
  const closer = new Closer(() => ({ x: host.clientWidth, y: host.clientHeight }));
  /** Straight down and still, the whole field between the title and the buttons, or closer when the player looks closer. */
  const map = (): { x: number; y: number; distance: number; pitch: number; heading: number; lift: number } => {
    const w = host.clientWidth, h = host.clientHeight, { scale, middle: at } = whole({ x: w, y: h }, { x: width, y: height }), tall = h / scale;
    const middle = closer.back({ x: w / 2, y: h / 2 }), distance = tall / 2 / Math.tan(FOV / 2) * Math.min(1, Math.max(w / h, 0.4)) / closer.times;
    // looking back while a battle is watched may end nearer than this
    camera.limits.far = Math.max(camera.limits.far, distance);
    return { x: (middle.x - w / 2) / scale, y: (at.y - middle.y) / scale, distance, pitch: DOWN, heading: 0, lift: 0 };
  };
  const speed = speedometer(host, () => stage.pace);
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

  /** Places along the front of every unit at the start, in real metres from the middle of the field. */
  const posts = ({ frames }: Recording): [number, number][] =>
    frames[0].flatMap((s) => Array.from({ length: Math.ceil((s.width * K) / 80) }, (_, i, n = Math.ceil((s.width * K) / 80)): [number, number] => {
      const along = ((i + 0.5) / n - 0.5) * s.width;
      return [(s.at.x + along * Math.sin(s.facing)) * K - width / 2, (s.at.y - along * Math.cos(s.facing)) * K - height / 2];
    }));
  const steered = (): boolean => performance.now() - touched <= RETURNS * 1000;

  return {
    direct: () => director,
    muster,
    stage,
    show(recording, time) {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (recording !== shown) (shown = recording), (director = null), (worn = false);
      if (mode === "plan" && time === 0) {
        const moved = lined === recording ? [] : muster.lineUp(recording);
        lined = recording;
        if (moved?.length !== 0) stage.clear(posts(recording));
        if (moved) stage.replace(moved);
        else stage.forget();
      } else {
        lined = null;
        if (muster.watch(recording, time * K * muster.roster.ticks_per_second, mode === "plan")) stage.restart();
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
      drawn = stage.draw(time * K, now);
      if (mode === "plan") captions.clear();
      else if (drawn) captions.draw(time * K, dt, stage, steered() ? null : director);
      const { x, y, distance, pitch, heading } = camera.now;
      sound.update({ recording, time, mode, ear: { x: (x + width / 2) / K, y: (y + height / 2) / K, height: (distance * Math.sin(pitch)) / K, right: -heading } });
    },
    pace: () => (mode === "plan" ? 1 : !drawn ? 0 : (director && !steered() ? director.speed(speedAt(camera.now.distance)) : Math.min(FASTEST, speedAt(camera.now.distance))) / K),
    look(how) {
      mode = how;
      closer.whole();
      touched = -Infinity;
    },
    sound: (on) => sound.on(on),
    toScreen(p: Vec) {
      const at = stage.project(p.x * K - width / 2, p.y * K - height / 2);
      return at ? { x: at[0], y: at[1] } : { x: -1e4, y: -1e4 };
    },
    toGround(p: Vec) {
      const at = stage.ground(p.x, p.y);
      return at ? { x: (at[0] + width / 2) / K, y: (at[1] + height / 2) / K } : { x: -1e4, y: -1e4 };
    },
    zoom(at, factor, to) {
      if (mode !== "plan") return;
      closer.zoom(at, factor, to);
      camera.jump(map());
    },
    dispose() {
      letGo();
      speed();
      sound.dispose();
      stage.destroy();
      muster.dispose();
      canvas.remove();
      captions.dispose();
    },
  };
}
