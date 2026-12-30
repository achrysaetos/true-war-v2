import { countryOf, type Site } from "./country.ts";

const scope = self as unknown as { onmessage: (e: MessageEvent<Site>) => void; postMessage: (a: unknown, give: Transferable[]) => void };
scope.onmessage = ({ data }) => {
  const made = countryOf(data), { survey: s, stands, models, shape, water, grain } = made;
  scope.postMessage({ ...made, survey: { ...s, place: undefined } }, [s.heights, s.country, stands.paint.data, models.mesh, models.slot, shape, water, ...grain].map((a) => a.buffer as ArrayBuffer));
};
