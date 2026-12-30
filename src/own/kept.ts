import { hostOf, type Own, readOwn } from "./own.ts";

/** The battle the player last put together, in this browser. */
let own: Own | null = null;

export function kept(): Own {
  try {
    own ??= readOwn(JSON.parse(localStorage.getItem("own") ?? "null"));
  } catch {
    // A page without storage still plays.
  }
  return (own ??= { ground: "cannae", hosts: [hostOf("cannae/carthage"), hostOf("carrhae/parthia")] });
}

export function keep(next: Own) {
  own = next;
  try {
    localStorage.setItem("own", JSON.stringify(own));
  } catch {
    // A page without storage still plays.
  }
}
