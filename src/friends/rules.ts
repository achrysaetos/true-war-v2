import type { battles } from "../battles/all.ts";
import type { Simulate } from "../shared/types.ts";
import type { read, sealOf, write } from "./letters.ts";

/**
 * Everything that decides what a letter's battle comes to. Each build puts it in a file of its own, `rules/NAME.js`, and
 * the page keeps the files of all earlier builds, so that an old letter is still fought as it was when it was written.
 */
export interface Rules {
  battles: typeof battles;
  simulate: Simulate;
  read: typeof read;
  write: typeof write;
  sealOf: typeof sealOf;
}
export { battles } from "../battles/all.ts";
export { simulate } from "../rules/simulate.ts";
export { read, sealOf, write } from "./letters.ts";

/** Where the page keeps the rules of this name. */
export const fileOf = (name: string) => new URL(`rules/${name}.js`, document.baseURI).href;
