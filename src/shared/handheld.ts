import type { Vec } from "./types.ts";

/** Whether a page of this size is a phone, held upright or sideways. The style sheets ask the same with `(max-width: 760px) and (orientation: portrait)` and `(max-height: 480px) and (orientation: landscape)`. */
export const handheld = ({ x, y }: Vec): boolean => (y >= x ? x <= 760 : y <= 480);
