/** The sculpted figures as they travel: every number is written as its difference from the one before it, which squeezes to less than half. */

/** One figure at one closeness: where its corners and its triangles' corners lie in the file, and how many there are. */
export interface Cut { v: number; nv: number; i: number; ni: number }
/** Bytes a corner takes. */
const CORNER = 20;

/** Runs over a file of figures in the order in which it travels, one row of bytes after another. */
function rows(cuts: Cut[], row: (from: number, step: number, count: number) => void): void {
  for (const { v, nv, i, ni } of cuts) {
    for (let k = 0; k < CORNER; k++) row(v + k, CORNER, nv);
    for (let k = 0; k < 2; k++) row(i + k, 2, ni);
  }
}
/** Whole words, since figures are laid end to end and the graphics chip starts nowhere else. */
const lengthOf = (cuts: Cut[]): number => Math.ceil(cuts.reduce((n, c) => Math.max(n, c.v + c.nv * CORNER, c.i + c.ni * 2), 0) / 4) * 4;

/** Triangles name corners soon after these are first met, so each is written as how far it lies behind the newest. */
function newest(view: DataView, cuts: Cut[], back: boolean): void {
  for (const { i, ni } of cuts)
    for (let k = 0, top = 0; k < ni; k++) {
      const at = i + k * 2, had = view.getUint16(at, true), made = (top - had) & 65535, corner = back ? made : had;
      view.setUint16(at, made, true);
      if (corner >= top) top = corner + 1;
    }
}

const through = (bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream): Promise<ArrayBuffer> => new Response(new Blob([bytes]).stream().pipeThrough(by)).arrayBuffer();

export async function pack(raw: Uint8Array, cuts: Cut[]): Promise<Uint8Array> {
  const bytes = raw.slice(0, lengthOf(cuts)), out: number[] = [];
  newest(new DataView(bytes.buffer), cuts, false);
  rows(cuts, (from, step, count) => {
    const corners = step === CORNER;
    for (let k = 0, was = 0; k < count; k++) {
      const now = bytes[from + k * step]!;
      out.push(corners ? (now - was) & 255 : now);
      was = now;
    }
  });
  return new Uint8Array(await through(Uint8Array.from(out), new CompressionStream("deflate-raw")));
}

export async function unpack(packed: Uint8Array<ArrayBuffer>, cuts: Cut[]): Promise<Uint8Array> {
  const from = new Uint8Array(await through(packed, new DecompressionStream("deflate-raw"))), bytes = new Uint8Array(lengthOf(cuts));
  let at = 0;
  rows(cuts, (to, step, count) => {
    const corners = step === CORNER;
    for (let k = 0, was = 0; k < count; k++) bytes[to + k * step] = was = corners ? (was + from[at++]!) & 255 : from[at++]!;
  });
  newest(new DataView(bytes.buffer), cuts, true);
  return bytes;
}
