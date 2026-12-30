import { battleOf } from "./general.ts";
import type { Own } from "./own.ts";

/** The enemy general thinks beside the page, while the atlas comes down on the field. */
onmessage = ({ data }: MessageEvent<Own>) => postMessage(battleOf(data));
