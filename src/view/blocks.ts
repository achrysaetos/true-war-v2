import { corners } from "../shared/formation.ts";
import { moment } from "../shared/moment.ts";
import type { CreateField, Vec } from "../shared/types.ts";

/** What a browser without WebGPU gets: the field from straight above, with a block for each unit. */
export const createBlocks: CreateField = async (host, scenario) => {
  const canvas = host.appendChild(document.createElement("canvas"));
  const ink = canvas.getContext("2d")!;
  const { width, height, areas } = scenario.ground;
  const scale = () => Math.min(host.clientWidth / width, host.clientHeight / height);
  const left = () => (host.clientWidth - width * scale()) / 2;
  const top = () => (host.clientHeight - height * scale()) / 2;
  const toScreen = (p: Vec) => ({ x: left() + p.x * scale(), y: top() + (height - p.y) * scale() });
  const toGround = (p: Vec) => ({ x: (p.x - left()) / scale(), y: height - (p.y - top()) / scale() });
  const fill = (points: Vec[], color: string) => {
    ink.beginPath();
    for (const p of points.map(toScreen)) ink.lineTo(p.x, p.y);
    ink.fillStyle = color;
    ink.fill();
  };
  return {
    toScreen,
    toGround,
    look() {},
    sound() {},
    dispose: () => canvas.remove(),
    show(recording, time) {
      const sharp = devicePixelRatio;
      canvas.width = host.clientWidth * sharp;
      canvas.height = host.clientHeight * sharp;
      ink.scale(sharp, sharp);
      for (const area of areas) fill(area.outline, area.kind === "river" ? "#c3d3d6" : "#e4dcc8");
      moment(recording, time).forEach((u, i) => {
        if (u.doing === "gone") return;
        ink.globalAlpha = u.doing === "rout" ? 0.35 : 1;
        fill(corners(u, u.depth), scenario.units[i].side === 0 ? "#2c4f93" : "#b23a2e");
        ink.globalAlpha = 1;
      });
    },
  };
};
