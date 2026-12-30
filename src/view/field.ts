import type { CreateField, FieldView, Recording, Scenario, Vec } from "../shared/types.ts";
import { createBlocks } from "./blocks.ts";
import { DOWN, FOV } from "./camera.ts";
import { Film } from "./film.ts";
import { hands } from "./hands.ts";
import { Muster } from "./muster.ts";
import { scene } from "./scene.ts";
import { Signs } from "./signs.ts";
import { createSound } from "./sound/index.ts";
import { BattleStage } from "./stage.ts";

/** Pixels kept free for the title and the buttons, above and below the map. */
const TITLE = 76, BAR = 84, SIDE = 16;
/** Seconds after the last drag before the camera goes back to filming by itself. */
const RETURNS = 14;

/** The battle as living figures on a paper atlas. */
export const createField: CreateField = paint;

/** The same, with its workings within reach of `dev/view`. */
export async function paint(host: HTMLElement, scenario: Scenario): Promise<FieldView & { muster?: Muster; stage?: BattleStage; signs?: Signs }> {
  const { width, height } = scenario.ground, { scenario: scenery, ground } = scene(scenario);
  const muster = new Muster(scenario, scenery, ground), canvas = document.createElement("canvas");
  const stage = await BattleStage.create(canvas, muster);
  if (!stage) return createBlocks(host, scenario);
  const signs = new Signs(scenario), sound = createSound(scenario);
  host.append(canvas, signs.canvas);

  const { camera } = stage;
  let mode: "plan" | "watch" = "plan", shown: Recording | null = null, film: Film | null = null, last = performance.now(), touched = -Infinity;
  /** Straight down and still, the whole field between the title and the buttons. */
  const map = (): { x: number; y: number; distance: number; pitch: number; heading: number; lift: number } => {
    const w = host.clientWidth, h = host.clientHeight, scale = Math.min((w - SIDE * 2) / width, (h - TITLE - BAR) / height), tall = h / scale;
    return { x: 0, y: (TITLE - BAR) / 2 / scale, distance: tall / 2 / Math.tan(FOV / 2) * Math.min(1, Math.max(w / h, 0.4)), pitch: DOWN, heading: 0, lift: 0 };
  };
  const letGo = hands(camera, host, () => mode === "watch", () => (touched = performance.now()));

  return {
    muster,
    stage,
    signs,
    show(recording, time) {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (recording !== shown) {
        shown = recording;
        film = null;
        muster.follow(recording);
        stage.forget();
      }
      if (mode === "watch" || time > 0) muster.work(time * muster.roster.ticks_per_second);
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
      const drawn = stage.draw(time, now);
      if (mode === "plan") signs.clear();
      else if (drawn) signs.draw(recording, time, camera.now.distance, stage.sight());
      const { x, y, distance, pitch, heading } = camera.now;
      sound.update({ recording, time, mode, ear: { x: x + width / 2, y: y + height / 2, height: distance * Math.sin(pitch), right: -heading } });
    },
    look(how) {
      mode = how;
      touched = -Infinity;
    },
    sound: (on) => sound.on(on),
    toScreen(p: Vec) {
      const at = stage.project(p.x - width / 2, p.y - height / 2);
      return at ? { x: at[0], y: at[1] } : { x: -1e4, y: -1e4 };
    },
    toGround(p: Vec) {
      const at = stage.ground(p.x, p.y);
      return at ? { x: at[0] + width / 2, y: at[1] + height / 2 } : { x: -1e4, y: -1e4 };
    },
    dispose() {
      letGo();
      sound.dispose();
      stage.destroy();
      canvas.remove();
      signs.canvas.remove();
    },
  };
}
