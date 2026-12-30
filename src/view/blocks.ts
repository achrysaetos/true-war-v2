import { corners } from "../shared/formation.ts";
import { moment } from "../shared/moment.ts";
import type { CreateField, Vec } from "../shared/types.ts";
import { Closer } from "./closer.ts";
import { createSound } from "./sound/index.ts";

/** What a browser without WebGPU gets: the field from straight above, with a block for each unit. */
export const createBlocks: CreateField = async (host, scenario) => {
  const canvas = host.appendChild(document.createElement("canvas"));
  const sound = createSound(scenario);
  let mode: "plan" | "watch" = "plan";
  const ink = canvas.getContext("2d")!;
  const { width, height, areas } = scenario.ground;
  const scale = () => Math.min(host.clientWidth / width, host.clientHeight / height);
  const left = () => (host.clientWidth - width * scale()) / 2;
  const top = () => (host.clientHeight - height * scale()) / 2;
  const closer = new Closer(() => ({ x: host.clientWidth, y: host.clientHeight }));
  const toScreen = (p: Vec) => closer.on({ x: left() + p.x * scale(), y: top() + (height - p.y) * scale() });
  const toGround = (at: Vec) => {
    const p = closer.back(at);
    return { x: (p.x - left()) / scale(), y: height - (p.y - top()) / scale() };
  };
  const fill = (points: Vec[], color: string) => {
    ink.beginPath();
    for (const p of points.map(toScreen)) ink.lineTo(p.x, p.y);
    ink.fillStyle = color;
    ink.fill();
  };
  return {
    toScreen,
    toGround,
    pace: () => 1,
    look(how) {
      mode = how;
      closer.whole();
    },
    zoom: (at, factor) => mode === "plan" && closer.zoom(at, factor),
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
      moment(recording, time).forEach((u, i) => {
        if (u.doing === "gone") return;
        ink.globalAlpha = u.doing === "rout" ? 0.35 : 1;
        fill(corners(u, u.depth), scenario.units[i].side === 0 ? "#2c4f93" : "#b23a2e");
        ink.globalAlpha = 1;
      });
      sound.update({ recording, time, mode, ear: { x: width / 2, y: height / 2, height, right: 0 } });
    },
  };
};
