import { corners } from "../shared/formation.ts";
import { moment } from "../shared/moment.ts";
import type { CreateField, UnitState, Vec } from "../shared/types.ts";
import { Closer } from "./closer.ts";
import { inksOf } from "./inks.ts";
import { createSound } from "./sound/index.ts";

/** Pixels round a block in which it is still meant. */
const NEAR = 14;

/** What a browser without WebGPU gets: the field from straight above, with a block for each unit. */
export const createBlocks: CreateField = async (host, scenario) => {
  const canvas = host.appendChild(document.createElement("canvas"));
  const sound = createSound(scenario);
  let mode: "plan" | "watch" = "plan";
  const ink = canvas.getContext("2d")!;
  const { width, height, areas } = scenario.ground, inks = inksOf(scenario);
  const page = () => ({ x: host.clientWidth, y: host.clientHeight });
  const closer = new Closer(page, scenario);
  const toScreen = (p: Vec) => {
    const { scale, middle } = closer.fit;
    return closer.on({ x: middle.x + (p.x - width / 2) * scale, y: middle.y - (p.y - height / 2) * scale });
  };
  const toGround = (at: Vec) => {
    const p = closer.back(at), { scale, middle } = closer.fit;
    return { x: width / 2 + (p.x - middle.x) / scale, y: height / 2 - (p.y - middle.y) / scale };
  };
  const fill = (points: Vec[], color: string) => {
    ink.beginPath();
    for (const p of points.map(toScreen)) ink.lineTo(p.x, p.y);
    ink.fillStyle = color;
    ink.fill();
  };
  let states: UnitState[] = [];
  return {
    flat: "cannot",
    toScreen,
    toGround,
    unitAt(p) {
      const { x, y } = toGround(p), near = NEAR / closer.fit.scale;
      const gaps = states.map(({ at, facing, width, depth, doing }) => {
        const ahead = Math.abs((x - at.x) * Math.cos(facing) + (y - at.y) * Math.sin(facing)), aside = Math.abs((x - at.x) * Math.sin(facing) - (y - at.y) * Math.cos(facing));
        return doing === "gone" ? Infinity : Math.hypot(Math.max(0, ahead - depth / 2), Math.max(0, aside - width / 2));
      }), least = Math.min(...gaps);
      return least < near ? gaps.indexOf(least) : -1;
    },
    pace: () => 1,
    look(how) {
      mode = how;
      closer.whole();
    },
    clearOf: (words, men) => closer.clearOf(words, men),
    frame: (places, part) => closer.frame(places, part),
    zoom: (at, factor, to) => mode === "plan" && closer.zoom(at, factor, to),
    sound: (on) => sound.on(on),
    dispose() {
      sound.dispose();
      canvas.remove();
    },
    show(recording, time) {
      const sharp = devicePixelRatio;
      canvas.width = host.clientWidth * sharp;
      canvas.height = host.clientHeight * sharp;
      ink.scale(sharp, sharp);
      for (const area of areas) fill(area.outline, ["river", "ford", "sea"].includes(area.kind) ? "#c3d3d6" : "#e4dcc8");
      states = moment(recording, time);
      states.forEach((u, i) => {
        if (u.doing === "gone") return;
        ink.globalAlpha = u.doing === "rout" ? 0.35 : 1;
        fill(corners(u, u.depth), inks[scenario.units[i].side]);
        ink.globalAlpha = 1;
      });
      sound.update({ recording, time, mode, ear: { x: width / 2, y: height / 2, height, right: 0 } });
    },
  };
};
