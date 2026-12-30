import { serve, type Ask } from "./drill.service.ts";

const scope = self as unknown as { onmessage: (e: MessageEvent<Ask>) => void; postMessage: (a: unknown, give: Transferable[]) => void };
const ask = serve((a) => scope.postMessage(a, [a.words.buffer as ArrayBuffer]));
scope.onmessage = ({ data }) => ask(data);
