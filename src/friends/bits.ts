/**
 * Numbers written as short as they can be. What was common so far costs little, what was rare costs more, and the whole is
 * one long fraction in letters and digits. Reading works in step with writing: both walk the same code, see `Pen`.
 */
const LETTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const SIXTY_TWO = BigInt(LETTERS.length);
const FULL = 1 << 12;
/** Far more than any plan takes. */
const MOST = 6000;

/** Writes what it is given, or reads it and gives back what it finds. `kind` names numbers that are alike, which share what was learnt. */
export interface Pen {
  readonly reading: boolean;
  bit(kind: string, on: boolean): boolean;
}

/** How likely a 0 is, for every kind of bit seen so far. */
class Chances {
  private readonly of = new Map<string, number>();
  at(kind: string) {
    return this.of.get(kind) ?? FULL / 2;
  }
  learn(kind: string, on: boolean) {
    const p = this.at(kind);
    this.of.set(kind, on ? p - (p >> 3) : p + ((FULL - p) >> 3));
  }
}

export class Writer implements Pen {
  readonly reading = false;
  private readonly chances = new Chances();
  private low = 0n;
  private range = 2 ** 32;
  private places = 32n;

  bit(kind: string, on: boolean) {
    const bound = Math.floor(this.range / FULL) * this.chances.at(kind);
    this.chances.learn(kind, on);
    if (on) {
      this.low += BigInt(bound);
      this.range -= bound;
    } else this.range = bound;
    while (this.range < 2 ** 24) {
      this.range *= 256;
      this.low <<= 8n;
      this.places += 8n;
    }
    return on;
  }

  /** The shortest fraction that lies in what is left of the range. */
  text(): string {
    const [whole, end] = [1n << this.places, this.low + BigInt(this.range)];
    for (let long = 0, scale = 1n; ; long++, scale *= SIXTY_TWO) {
      let digits = (this.low * scale + whole - 1n) / whole;
      if (digits * whole >= end * scale) continue;
      let text = "";
      for (let i = 0; i < long; i++, digits /= SIXTY_TWO) text = LETTERS[Number(digits % SIXTY_TWO)] + text;
      return text;
    }
  }
}

export class Reader implements Pen {
  readonly reading = true;
  private readonly chances = new Chances();
  private readonly value: bigint;
  private ahead: bigint;
  private code: number;
  private range = 2 ** 32;

  constructor(text: string) {
    if (text.length > MOST) throw new Error("Too long");
    let [digits, scale] = [0n, 1n];
    for (const letter of text) {
      const digit = LETTERS.indexOf(letter);
      if (digit < 0) throw new Error(`No letter of ours: ${letter}`);
      digits = digits * SIXTY_TWO + BigInt(digit);
      scale *= SIXTY_TWO;
    }
    this.ahead = BigInt(text.length * 6 + 64);
    this.value = (digits << this.ahead) / scale;
    this.ahead -= 32n;
    this.code = Number(this.value >> this.ahead);
  }

  bit(kind: string) {
    const bound = Math.floor(this.range / FULL) * this.chances.at(kind);
    const on = this.code >= bound;
    this.chances.learn(kind, on);
    if (on) {
      this.code -= bound;
      this.range -= bound;
    } else this.range = bound;
    while (this.range < 2 ** 24) {
      this.range *= 256;
      this.ahead -= 8n;
      if (this.ahead < 0n) throw new Error("It ends too early");
      this.code = this.code * 256 + Number((this.value >> this.ahead) & 255n);
    }
    return on;
  }
}

/** A whole number below `size`, each as likely as the next. */
export function below(pen: Pen, kind: string, size: number, n: number): number {
  let found = 0;
  for (let half = Math.ceil(Math.log2(size)) - 1; half >= 0; half--) found = found * 2 + Number(pen.bit(`${kind}#${half}`, ((n >> half) & 1) === 1));
  if (found >= size) throw new Error(`No such ${kind}`);
  return found;
}

/** Any whole number. Small ones are short. */
export function whole(pen: Pen, kind: string, n: number): number {
  if (!pen.bit(`${kind}?`, n !== 0)) return 0;
  const far = Math.abs(n) - 1;
  let long = 0;
  while (pen.bit(`${kind}>${long}`, far + 1 >= 2 ** (long + 1))) if (++long > 24) throw new Error("Too large");
  let found = 1;
  for (let i = long - 1; i >= 0; i--) found = found * 2 + Number(pen.bit(`${kind}${long}.${i}`, (((far + 1) >> i) & 1) === 1));
  return pen.bit(`${kind}-`, n < 0) ? -found : found;
}
