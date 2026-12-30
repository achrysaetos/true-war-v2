import { renderBank, type Wanted } from "./synth/bank.ts";

const port = self as unknown as { postMessage(message: unknown): void; onmessage: (e: MessageEvent<Wanted>) => void };
port.onmessage = ({ data }) => {
  // The sounds are copied, not handed over: later ones are still made from them.
  for (const made of renderBank(data)) if (made) port.postMessage(made);
  port.postMessage(null);
};
