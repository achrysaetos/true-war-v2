/// <reference types="@webgpu/types" />
export const COLOR: GPUTextureFormat = "rgb10a2unorm";
export const DEPTH: GPUTextureFormat = "depth32float";
export const SAMPLES = 4;

/** A program for the graphics chip. It is made beside the page, and is there once `Gpu.ready` has answered. */
export interface Program<T> { it: T }

export class Gpu {
  readonly frameLayout: GPUBindGroupLayout;
  readonly device: GPUDevice;

  constructor(device: GPUDevice) {
    this.device = device;
    const V = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    this.frameLayout = device.createBindGroupLayout({
      label: "frame",
      entries: [
        { binding: 0, visibility: V | GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "depth", viewDimension: "2d-array" } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "comparison" } },
        { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} },
        { binding: 4, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      ],
    });
  }
  private readonly coming: Promise<unknown>[] = [];
  /** Waits for every program asked for so far, so that none has to be made while a picture waits for it. */
  async ready(): Promise<void> {
    await Promise.all(this.coming);
  }
  private soon<T>(made: Promise<T>): Program<T> {
    const program = {} as Program<T>;
    this.coming.push(made.then((it) => (program.it = it)));
    return program;
  }
  render(what: GPURenderPipelineDescriptor): Program<GPURenderPipeline> {
    return this.soon(this.device.createRenderPipelineAsync(what));
  }
  compute(label: string, code: string, bindGroupLayouts: GPUBindGroupLayout[]): Program<GPUComputePipeline> {
    return this.soon(this.device.createComputePipelineAsync({ label, layout: this.device.createPipelineLayout({ bindGroupLayouts }), compute: { module: this.module(label, code), entryPoint: "main" } }));
  }
  private made: { destroy(): void }[] | null = null;
  /** Runs `f` and hands back everything it put on the graphics chip, to be freed when that is no longer shown. */
  collect(f: () => void): { destroy(): void }[] {
    const mine = (this.made = [] as { destroy(): void }[]);
    f();
    this.made = null;
    return mine;
  }
  private own<T extends { destroy(): void }>(x: T): T {
    this.made?.push(x);
    return x;
  }
  buffer(label: string, size: number, usage: number): GPUBuffer {
    return this.own(this.device.createBuffer({ label, size: Math.max(16, Math.ceil(size / 4) * 4), usage: usage | GPUBufferUsage.COPY_DST }));
  }
  filled(label: string, data: ArrayBufferView, usage: number): GPUBuffer {
    const b = this.buffer(label, data.byteLength, usage);
    this.device.queue.writeBuffer(b, 0, data.buffer as ArrayBuffer, data.byteOffset, data.byteLength);
    return b;
  }
  module(label: string, code: string): GPUShaderModule {
    return this.device.createShaderModule({ label, code: "diagnostic(off, derivative_uniformity);\n" + code });
  }
  texture(label: string, w: number, h: number, format: GPUTextureFormat, usage: number, extra: Partial<GPUTextureDescriptor> = {}): GPUTexture {
    return this.own(this.device.createTexture({ label, size: [w, h], format, usage, ...extra }));
  }
}

/** Opaque geometry drawn into the picture. */
export function opaque(gpu: Gpu, label: string, module: GPUShaderModule, layouts: GPUBindGroupLayout[], buffers: GPUVertexBufferLayout[], o: Partial<{ vs: string; fs: string; cull: GPUCullMode; blend: GPUBlendState; write: boolean; topology: GPUPrimitiveTopology; depth: boolean }> = {}): Program<GPURenderPipeline> {
  return gpu.render({
    label,
    layout: gpu.device.createPipelineLayout({ bindGroupLayouts: layouts }),
    vertex: { module, entryPoint: o.vs ?? "vs", buffers },
    fragment: { module, entryPoint: o.fs ?? "fs", targets: [o.blend ? { format: COLOR, blend: o.blend } : { format: COLOR }] },
    primitive: { topology: o.topology ?? "triangle-list", cullMode: o.cull ?? "none" },
    ...(o.depth === false ? {} : { depthStencil: { format: DEPTH, depthWriteEnabled: o.write ?? true, depthCompare: "greater-equal" as const } }),
    multisample: { count: SAMPLES },
  });
}

/** The same geometry seen from the sun. */
export function caster(gpu: Gpu, label: string, module: GPUShaderModule, layouts: GPUBindGroupLayout[], buffers: GPUVertexBufferLayout[]): Program<GPURenderPipeline> {
  return gpu.render({
    label,
    layout: gpu.device.createPipelineLayout({ bindGroupLayouts: layouts }),
    vertex: { module, entryPoint: "vsShadow", buffers },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: "less", depthBias: 1, depthBiasSlopeScale: 1.6 },
  });
}
export const OVER: GPUBlendState = {
  color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
  alpha: { srcFactor: "zero", dstFactor: "one", operation: "add" },
};
/** Darkens like ink on paper: color where alpha is 1, untouched where it is 0. */
export const STAIN: GPUBlendState = {
  color: { srcFactor: "dst", dstFactor: "one-minus-src-alpha", operation: "add" },
  alpha: { srcFactor: "zero", dstFactor: "one", operation: "add" },
};
