/** The sculpted figures as they travel: every number is written as its difference from the one before it, which squeezes to less than half. The
 * numbers are the grey points of a real picture, since some hosts give strangers with a link only files of the kinds a page is made of. */

/** One figure at one closeness: where its corners and its triangles' corners lie in the file, and how many there are. */
export interface Cut { v: number; nv: number; i: number; ni: number }
/** Bytes a corner takes, and points along a line of the picture. */
const CORNER = 20, WIDE = 1024;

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

const through = async (bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(by)).arrayBuffer());

const SIGNED = [137, 80, 78, 71, 13, 10, 26, 10], HEAD = 0x49484452, DATA = 0x49444154, END = 0x49454e44;
/** One block of a PNG: its length, its name, what it holds, and a sum to check them by. */
function block(name: number, held: Uint8Array): Uint8Array {
  const all = new Uint8Array(held.length + 12), view = new DataView(all.buffer);
  view.setUint32(0, held.length);
  view.setUint32(4, name);
  all.set(held, 8);
  let sum = -1;
  for (const b of all.subarray(4, held.length + 8)) {
    sum ^= b;
    for (let k = 0; k < 8; k++) sum = (sum >>> 1) ^ (sum & 1 ? 0xedb88320 : 0);
  }
  view.setUint32(held.length + 8, ~sum >>> 0);
  return all;
}
/** Numbers as a grey picture. Every line begins with a 0, which says that its points are written as they are. */
async function pictured(numbers: number[]): Promise<Uint8Array> {
  const high = Math.ceil(numbers.length / WIDE), lines = new Uint8Array(high * (WIDE + 1)), size = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 8, 0, 0, 0, 0]), view = new DataView(size.buffer);
  numbers.forEach((n, k) => (lines[k + Math.floor(k / WIDE) + 1] = n));
  view.setUint32(0, WIDE);
  view.setUint32(4, high);
  const parts = [Uint8Array.from(SIGNED), block(HEAD, size), block(DATA, await through(lines, new CompressionStream("deflate"))), block(END, new Uint8Array())];
  return Uint8Array.from(parts.flatMap((p) => [...p]));
}
/** The lines of such a picture, read from the file itself: a drawn picture might come back in slightly other shades. */
function lined(picture: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const view = new DataView(picture.buffer, picture.byteOffset, picture.length);
  let at = SIGNED.length;
  while (view.getUint32(at + 4) !== DATA) at += view.getUint32(at) + 12;
  return through(picture.subarray(at + 8, at + 8 + view.getUint32(at)), new DecompressionStream("deflate"));
}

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
  return pictured(out);
}

export async function unpack(packed: Uint8Array<ArrayBuffer>, cuts: Cut[]): Promise<Uint8Array> {
  const from = await lined(packed), next = (): number => from[at + Math.floor(at++ / WIDE) + 1]!, bytes = new Uint8Array(lengthOf(cuts));
  let at = 0;
  rows(cuts, (to, step, count) => {
    const corners = step === CORNER;
    for (let k = 0, was = 0; k < count; k++) bytes[to + k * step] = was = corners ? (was + next()) & 255 : next();
  });
  newest(new DataView(bytes.buffer), cuts, true);
  return bytes;
}
