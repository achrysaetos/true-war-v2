/**
 * Everything that decides what a letter's battle comes to. Each build puts it in a file of its own, see `build.ts`, and the
 * page keeps the files of all earlier builds, so that an old letter is still fought as it was when it was written.
 */
export { battles } from "../battles/all.ts";
export { simulate } from "../rules/simulate.ts";
export { led } from "../shared/led.ts";
export { raised } from "./fields.ts";
export { read, sealOf, write } from "./letters.ts";
export { plain } from "./plans.ts";
