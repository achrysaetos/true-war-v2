import type { Kind } from "./letters.ts";

/**
 * How a letter travels: one word of letters and digits. First a digit for its kind, then the name of the rules it was
 * written under, then two that show whether the word is whole. This part never changes, because old letters are read by it.
 */
const KINDS: Kind[] = ["dare", "seal", "answer", "duel"];
export const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
/** An address inside claude.ai hands on at most this much, and nothing at all of a longer one. */
const ADDRESS = 128;

/** No letter is as long as this, nor broken into so many lines by a mail program. */
const MOST = 20000;
const PIECES = 40;

declare const __RULES__: string;
/** The rules this page fights by, named by what is in them. Tests have none. */
export const RULES = typeof __RULES__ === "undefined" ? "test" : __RULES__;

export interface Envelope {
  kind: Kind;
  rules: string;
  text: string;
}

function check(said: string) {
  let n = 2166136261;
  for (let i = 0; i < said.length; i++) n = Math.imul(n ^ said.charCodeAt(i), 16777619) >>> 0;
  return DIGITS[n % 62] + DIGITS[Math.floor(n / 62) % 62];
}

export const wrap = ({ kind, rules, text }: Envelope) => {
  const first = `${KINDS.indexOf(kind) + 1}${rules}`;
  return first + check(first + text) + text;
};

/** Null when the word is no letter, or not all of one. */
export function unwrap(word: string): Envelope | null {
  const [, first, sum, text] = word.match(/^([1-4][0-9A-Za-z]{4})([0-9A-Za-z]{2})([0-9A-Za-z]*)$/) ?? [];
  if (!first || check(first + text) !== sum) return null;
  return { kind: KINDS[Number(first[0]) - 1], rules: first.slice(1), text };
}

/** The letter in whatever was pasted: an address, a whole message, or the bare word broken over lines. */
export function find(said: string): string | null {
  const words = said.slice(0, MOST).match(/[0-9A-Za-z]+/g) ?? [];
  for (let i = 0; i < words.length; i++) for (let j = /^[1-4]/.test(words[i]) ? Math.min(words.length, i + PIECES) : i; j > i; j--) {
    const word = words.slice(i, j).join("");
    if (unwrap(word)) return word;
  }
  return null;
}

export const fits = (word: string) => word.length <= ADDRESS;
