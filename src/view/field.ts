import type { CreateField, FieldView, Recording, Scenario, Vec } from "../shared/types.ts";
import { createBlocks } from "./blocks.ts";
import { DOWN, FOV } from "./camera.ts";
import { Film } from "./film.ts";
import { hands } from "./hands.ts";
import { lerp, smooth } from "./math.ts";
import { Muster } from "./muster.ts";
import { scene } from "./scene.ts";
import { speedometer } from "./speedometer.ts";
import { Signs } from "./signs.ts";
import { createSound } from "./sound/index.ts";
import { BattleStage } from "./stage.ts";

/** Pixels kept free for the title and the buttons, above and below the map. */
const TITLE = 76, BAR = 84, SIDE = 16;
/** Seconds after the last drag before the camera goes back to filming by itself. */
const RETURNS = 14;
/** Real metres from the camera: nearer than the first, where legs can be told apart, time runs as in life, and beyond the second as fast as the battle is watched. */
const LIFELIKE = 260, FAST = 1100;

/** The battle as living figures on a paper atlas. */
export const createField: CreateField = paint;

/** The same, with its workings within reach of `dev/view`. */
export async function paint(host: HTMLElement, scenario: Scenario): Promise<FieldView & { muster?: Muster; stage?: BattleStage; signs?: Signs; ink?: (recording: Recording, time: number) => void }> {
  // the rules and the plan have metres of their own; everything the stage draws is in real ones
  const { scale: K } = scenario, width = scenario.ground.width * K, height = scenario.ground.height * K, { scenario: scenery, ground } = scene(scenario);
  const muster = new Muster(scenario, scenery, ground), canvas = document.createElement("canvas");
  const stage = await BattleStage.create(canvas, muster);
  if (!stage) return createBlocks(host, scenario);
  const signs = new Signs(scenario), sound = createSound(scenario);
  host.append(canvas, signs.canvas);

  const { camera } = stage;
  let mode: "plan" | "watch" = "plan", shown: Recording | null = null, film: Film | null = null, last = performance.now(), touched = -Infinity;
  /** The recording whose first moment the men stand in, and whether the ground is being worn by the one on show. */
  let lined: Recording | null = null, worn = false;
  /** Straight down and still, the whole field between the title and the buttons. */
  const map = (): { x: number; y: number; distance: number; pitch: number; heading: number; lift: number } => {
    const w = host.clientWidth, h = host.clientHeight, scale = Math.min((w - SIDE * 2) / width, (h - TITLE - BAR) / height), tall = h / scale;
    return { x: 0, y: (TITLE - BAR) / 2 / scale, distance: tall / 2 / Math.tan(FOV / 2) * Math.min(1, Math.max(w / h, 0.4)), pitch: DOWN, heading: 0, lift: 0 };
  };
  const speed = speedometer(host, () => stage.pace);
  const letGo = hands(camera, host, () => mode === "watch", () => (touched = performance.now()));

  /** Places along the front of every unit at the start, in real metres from the middle of the field. */
  const posts = ({ frames }: Recording): [number, number][] =>
    frames[0].flatMap((s) => Array.from({ length: Math.ceil((s.width * K) / 80) }, (_, i, n = Math.ceil((s.width * K) / 80)): [number, number] => {
      const along = ((i + 0.5) / n - 0.5) * s.width;
      return [(s.at.x + along * Math.sin(s.facing)) * K - width / 2, (s.at.y - along * Math.cos(s.facing)) * K - height / 2];
    }));

  /** The marks over the picture, which know only the metres of the rules. */
  const ink = (recording: Recording, time: number): void => {
    const sight = stage.sight();
    signs.draw(recording, time, camera.now.distance / K, (x, y) => sight(x * K, y * K));
  };

  return {
    ink,
    muster,
    stage,
    signs,
    show(recording, time) {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (recording !== shown) (shown = recording), (film = null), (worn = false);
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
        film ??= new Film(scenario, recording);
        if (now - touched > RETURNS * 1000) film.guide(camera, time, dt, host.clientWidth / host.clientHeight);
        camera.update(dt);
      }
      const drawn = stage.draw(time * K, now);
      if (mode === "plan") signs.clear();
      else if (drawn) ink(recording, time);
      const { x, y, distance, pitch, heading } = camera.now;
      sound.update({ recording, time, mode, ear: { x: (x + width / 2) / K, y: (y + height / 2) / K, height: (distance * Math.sin(pitch)) / K, right: -heading } });
    },
    pace: () => (mode === "plan" ? 1 : lerp(1 / K, 1, smooth(Math.log(LIFELIKE), Math.log(FAST), Math.log(camera.now.distance)))),
    look(how) {
      mode = how;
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
    dispose() {
      letGo();
      speed();
      sound.dispose();
      stage.destroy();
      muster.dispose();
      canvas.remove();
      signs.canvas.remove();
    },
  };
}
