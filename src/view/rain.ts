import { opaque, OVER, type Gpu, type Program } from "./gpu.ts";
import { RAIN } from "./wgsl/rain.ts";

/** Streaks at the heaviest. */
const DROPS = 9000;

/** Falling rain, in a box of air that goes with the eye. It hangs on the battle's own clock, so it stands still when the battle does. */
export class Rain {
  private readonly pipe?: Program<GPURenderPipeline>;
  private readonly group?: GPUBindGroup;
  private readonly drops: number;

  constructor(gpu: Gpu, heavy: number, wind: readonly [number, number]) {
    this.drops = Math.round(DROPS * Math.min(1, heavy));
    if (!this.drops) return;
    const layout = gpu.device.createBindGroupLayout({ label: "rain", entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: "uniform" } }] });
    this.group = gpu.device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: gpu.filled("rain", new Float32Array([...wind, heavy, 0]), GPUBufferUsage.UNIFORM) } }] });
    this.pipe = opaque(gpu, "rain", gpu.module("rain", RAIN), [gpu.frameLayout, layout], [], { topology: "triangle-strip", blend: OVER, write: false });
  }
  /** Needs the picture's own depth, so that no drop falls in front of what stands before it. */
  draw(p: GPURenderPassEncoder): void {
    if (!this.pipe) return;
    p.setPipeline(this.pipe.it);
    p.setBindGroup(1, this.group!);
    p.draw(4, this.drops);
  }
}
