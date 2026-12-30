// The browser every tool here opens. `soft` draws with WebGPU but without a graphics chip.
// Playwright has to be installed, for example with `npm install --no-save playwright`.
import { createRequire } from "node:module";
export const { chromium } = createRequire(import.meta.url)("playwright");
export const soft = ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--ignore-gpu-blocklist", "--use-angle=vulkan", "--use-vulkan=swiftshader", "--enable-features=Vulkan", "--disable-vulkan-surface", "--disable-gpu-watchdog"];
