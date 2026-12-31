import { hash1 } from "./math.ts";

/** Whether a man of this look is one of the few whose shield is painted the other way round, as in wgsl/crowd.ts. */
export const marked = (look: number): boolean => hash1((look ^ 77) >>> 0) < 0.018;
